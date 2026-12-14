"use client";

import { rgbaToThumbHash, thumbHashToDataURL } from "thumbhash";

export type Processed = {
  kind: "photo" | "video";
  full: Blob; // re-encoded photo, or the original video file
  thumb: Blob; // small photo, or the video's poster frame
  width: number;
  height: number;
  duration_s: number | null;
  thumbhash: string;
  takenAt: Date | null;
  preview: string; // object URL for the composer
};

const FULL = 2400;
const THUMB = 900;

function toBase64(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

const placeholders = new Map<string, string | undefined>();

/** Blurred placeholder for a photo. Decoding one draws a small PNG, so each is made once and reused. */
export function hashToDataURL(hash: string | null) {
  if (!hash) return undefined;
  if (placeholders.has(hash)) return placeholders.get(hash);
  let url: string | undefined;
  try {
    const bin = atob(hash);
    url = thumbHashToDataURL(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    url = undefined;
  }
  placeholders.set(hash, url);
  return url;
}

function canvasFor(src: CanvasImageSource, w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Re-encoding drops all metadata, including GPS location. */
async function encode(c: HTMLCanvasElement, quality: number): Promise<Blob> {
  const webp = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", quality));
  if (webp && webp.type === "image/webp") return webp;
  return new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("encode"))), "image/jpeg", quality));
}

function thumbhashOf(src: CanvasImageSource, w: number, h: number) {
  const c = canvasFor(src, w, h, 100);
  const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  return toBase64(rgbaToThumbHash(c.width, c.height, data));
}

async function readDate(file: File): Promise<Date | null> {
  try {
    const exifr = (await import("exifr")).default;
    const tags = await exifr.parse(file, ["DateTimeOriginal", "CreateDate"]);
    const d = tags?.DateTimeOriginal ?? tags?.CreateDate;
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  } catch {
    return null;
  }
}

export async function processPhoto(file: File): Promise<Processed> {
  const takenAt = (await readDate(file)) ?? (file.lastModified ? new Date(file.lastModified) : null);
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`${file.name} couldn't be opened. On a computer, export HEIC photos as JPEG first.`);
  }
  const { width, height } = bmp;
  const fullC = canvasFor(bmp, width, height, FULL);
  const [full, thumb] = await Promise.all([encode(fullC, 0.86), encode(canvasFor(bmp, width, height, THUMB), 0.8)]);
  const thumbhash = thumbhashOf(bmp, width, height);
  bmp.close();
  return { kind: "photo", full, thumb, width: fullC.width, height: fullC.height, duration_s: null, thumbhash, takenAt, preview: URL.createObjectURL(thumb) };
}

export async function processVideo(file: File): Promise<Processed> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  await new Promise<void>((res, rej) => {
    video.onloadeddata = () => res();
    video.onerror = () => rej(new Error(`${file.name} can't be played in this browser. On iPhone, set Camera › Formats to Most Compatible.`));
    video.load();
  });
  if (video.duration > 75) throw new Error(`${file.name} is longer than a minute. Trim it first.`);
  video.currentTime = Math.min(0.4, video.duration / 2);
  await new Promise((r) => (video.onseeked = r));
  const w = video.videoWidth, h = video.videoHeight;
  const thumb = await encode(canvasFor(video, w, h, THUMB), 0.8);
  const thumbhash = thumbhashOf(video, w, h);
  const duration = video.duration;
  URL.revokeObjectURL(url);
  return {
    kind: "video",
    full: file,
    thumb,
    width: w,
    height: h,
    duration_s: Math.round(duration * 10) / 10,
    thumbhash,
    takenAt: file.lastModified ? new Date(file.lastModified) : null,
    preview: URL.createObjectURL(thumb),
  };
}

export function processFile(file: File) {
  return file.type.startsWith("video/") ? processVideo(file) : processPhoto(file);
}

/** PUT with progress, which fetch can't report. */
export function upload(url: string, blob: Blob, onProgress: (f: number) => void) {
  return new Promise<void>((res, rej) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", blob.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? res() : rej(new Error("Upload failed. Check your connection and try again.")));
    xhr.onerror = () => rej(new Error("Upload failed. Check your connection and try again."));
    xhr.send(blob);
  });
}

export async function avatarBlob(file: File) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = 400;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 400, 400);
  bmp.close();
  return new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.85));
}
