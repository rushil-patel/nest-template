"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { discardVoice, prepareVoice, saveLetter } from "@/app/actions/letters";
import { BackButton } from "@/components/BackButton";
import { Tag } from "@/components/lp";
import { Button, ErrorLine, Field, Label } from "@/components/ui";
import { MAX_VOICE, longDate, type Occasion } from "@/lib/letters";
import { APP_NAME } from "@/lib/brand";

type Initial = { id: string; body: string; occasion: string; openOn: string | null; audio: string | null; audioSeconds: number | null };

type Voice =
  | { state: "none" }
  | { state: "recording"; started: number }
  | { state: "recorded"; blob: Blob; type: string; seconds: number; url: string }
  | { state: "kept"; url: string; seconds: number }; // the voice note already on a letter being changed

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function recorderType() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export function LetterWriter({ name, occasions, tomorrow, privacy, initial }: { name: string; occasions: Occasion[]; tomorrow: string; privacy: string; initial?: Initial }) {
  const router = useRouter();
  const preset = initial ? occasions.find((o) => o.label === initial.occasion && o.openOn === initial.openOn) : undefined;
  const [pick, setPick] = useState<string>(initial ? (preset?.key ?? "other") : "");
  const [customLabel, setCustomLabel] = useState(initial && !preset ? initial.occasion : "");
  const [customDate, setCustomDate] = useState(initial && !preset ? (initial.openOn ?? "") : "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [voice, setVoice] = useState<Voice>(initial?.audio ? { state: "kept", url: initial.audio, seconds: initial.audioSeconds ?? 0 } : { state: "none" });
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const recorder = useRef<MediaRecorder | null>(null);
  const text = useRef<HTMLTextAreaElement>(null);

  // The page grows with the letter instead of scrolling inside a box.
  useEffect(() => {
    const t = text.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.max(t.scrollHeight, 280)}px`;
  }, [body]);

  // Recording clock, and the ten-minute limit.
  useEffect(() => {
    if (voice.state !== "recording") return;
    const tick = setInterval(() => {
      const s = (Date.now() - voice.started) / 1000;
      setNow(s);
      if (s >= MAX_VOICE) recorder.current?.stop();
    }, 250);
    return () => clearInterval(tick);
  }, [voice]);

  // Stop the microphone if someone leaves mid-recording.
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  const record = async () => {
    setError(null);
    const type = recorderType();
    if (type === null || !navigator.mediaDevices?.getUserMedia) return setError("This browser can't record. Write the letter instead.");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setError(`${APP_NAME} needs the microphone to record. Allow it in your browser's settings, then try again.`);
    }
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    const started = Date.now();
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const kind = (rec.mimeType || type || "audio/webm").split(";")[0];
      const blob = new Blob(chunks, { type: kind });
      const seconds = Math.min(MAX_VOICE, (Date.now() - started) / 1000);
      if (seconds < 1 || !blob.size) return setVoice({ state: "none" });
      setVoice({ state: "recorded", blob, type: kind, seconds, url: URL.createObjectURL(blob) });
    };
    recorder.current = rec;
    rec.start(1000);
    setNow(0);
    setVoice({ state: "recording", started });
  };

  const stop = () => recorder.current?.state === "recording" && recorder.current.stop();

  const clearVoice = () => {
    if (voice.state === "recorded") URL.revokeObjectURL(voice.url);
    setVoice({ state: "none" });
  };

  const chosen = pick === "other" ? { label: customLabel.trim(), openOn: customDate || null } : occasions.find((o) => o.key === pick);
  const ready = !!chosen?.label && (pick !== "other" || !!customDate) && (body.trim().length > 0 || voice.state === "recorded" || voice.state === "kept") && voice.state !== "recording";

  const seal = () =>
    start(async () => {
      setError(null);
      if (!chosen) return setError("Pick when the letter opens.");
      let upload: { key: string; type: string; seconds: number } | null = null;
      if (voice.state === "recorded") {
        const slot = await prepareVoice(voice.type);
        if (!slot.ok) return setError(slot.error);
        const put = await fetch(slot.url, { method: "PUT", body: voice.blob, headers: { "content-type": voice.type } }).catch(() => null);
        if (!put?.ok) return setError("The voice note didn't upload. Check your connection and try again.");
        upload = { key: slot.key, type: voice.type, seconds: voice.seconds };
      }
      const keep = voice.state === "kept";
      const r = await saveLetter({
        id: initial?.id,
        body,
        occasion: chosen.label,
        openOn: chosen.openOn,
        // Changing a letter and leaving its voice note alone: send nothing new, keep what's there.
        voice: upload ?? (keep ? KEEP : null),
      });
      if (!r.ok) {
        if (upload) await discardVoice(upload.key);
        return setError(r.error);
      }
      router.push(initial ? `/letters/${r.id}` : `/letters?sealed=${r.id}`);
    });

  return (
    <main className="mx-auto max-w-md pb-28">
      <header className="pt-safe sticky top-0 z-20 border-b-2 border-edge bg-paper">
        <div className="flex h-16 items-center gap-1 px-2">
          <BackButton fallback="/letters" />
          <h1 className="t-heading">{initial ? "Change your letter" : `A letter to ${name}`}</h1>
        </div>
      </header>

      <section className="px-4 pt-6">
        <Label>When should it open?</Label>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="When it opens">
          {occasions.map((o) => (
            <Tag key={o.key} role="radio" selected={pick === o.key} onClick={() => setPick(o.key)}>
              {o.label}
            </Tag>
          ))}
          <Tag role="radio" selected={pick === "other"} onClick={() => setPick("other")}>
            Another day
          </Tag>
        </div>
        {pick === "other" && (
          <div className="mt-4 space-y-3">
            <Field label="What's the day?" value={customLabel} maxLength={60} placeholder="First day of school" onChange={(e) => setCustomLabel(e.target.value)} />
            <Field label="Opens on" type="date" min={tomorrow} value={customDate} onChange={(e) => setCustomDate(e.target.value)} />
          </div>
        )}
        {chosen?.openOn && pick !== "other" && <p className="t-body mt-3 text-ink-muted">Opens {longDate(chosen.openOn)}.</p>}
        {chosen && !chosen.openOn && pick !== "other" && <p className="t-body mt-3 text-ink-muted">No date: it waits until the parents open it.</p>}
      </section>

      <section className="mt-8 px-4">
        <label htmlFor="letter" className="sr-only">
          Your letter
        </label>
        <div className="rounded-[6px] bg-mat px-5 pt-5 pb-6 shadow-[var(--shadow-paper)]" style={{ transform: "rotate(-0.6deg)" }}>
          <textarea
            id="letter"
            ref={text}
            value={body}
            maxLength={20000}
            onChange={(e) => setBody(e.target.value)}
            placeholder={`Dear ${name},`}
            className="block w-full resize-none bg-transparent text-[#2d2a32] outline-none placeholder:text-[#6b6470] [background-attachment:local] [background-image:repeating-linear-gradient(transparent_0_31px,#e4d9c6_31px_32px)] t-hand leading-[32px]"
          />
        </div>
      </section>

      <section className="mt-8 px-4">
        <Label>Voice note</Label>
        <div className="mt-2 rounded-[14px] border-2 border-line bg-paper-raised p-4">
          {voice.state === "none" && (
            <div className="flex items-center justify-between gap-4">
              <p className="t-body text-ink-muted">Say it in your own voice, up to ten minutes.</p>
              <Button size="sm" onClick={record}>
                Record
              </Button>
            </div>
          )}
          {voice.state === "recording" && (
            <div className="flex items-center justify-between gap-4" role="status">
              <p className="t-body flex items-center gap-2">
                <span className="size-3 animate-pulse rounded-full bg-coral" aria-hidden />
                Recording {clock(now)} <span className="text-ink-muted">of {clock(MAX_VOICE)}</span>
              </p>
              <Button size="sm" onClick={stop}>
                Stop
              </Button>
            </div>
          )}
          {(voice.state === "recorded" || voice.state === "kept") && (
            <div className="space-y-3">
              <audio controls preload="metadata" src={voice.url} className="w-full" />
              <div className="flex items-center justify-between">
                <span className="t-body text-ink-muted">{clock(voice.seconds)}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={clearVoice}>
                    Remove
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      clearVoice();
                      void record();
                    }}
                  >
                    Record again
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="mt-8 px-4">
        <p className="t-body text-ink-muted">{privacy}</p>
        <ErrorLine>{error}</ErrorLine>
        <Button variant="primary" block className="mt-4" busy={busy} disabled={!ready} onClick={seal}>
          {initial ? "Save changes" : "Seal the letter"}
        </Button>
      </section>
    </main>
  );
}

/** Marker for "leave the voice note as it is" when changing a letter. */
const KEEP = { key: "keep", type: "keep", seconds: 0 };
