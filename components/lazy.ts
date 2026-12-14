"use client";

import dynamic from "next/dynamic";

/*
  Pieces that only appear after a tap: kept out of the first download, and fetched while the phone is idle
  so they open instantly the first time.
*/
const loadLightbox = () => import("./Lightbox").then((m) => m.Lightbox);
const loadPostMenu = () => import("./PostMenu").then((m) => m.PostMenu);
const loadStickerSheet = () => import("./StickerSheet").then((m) => m.StickerSheet);

export const Lightbox = dynamic(loadLightbox, { ssr: false });
export const PostMenu = dynamic(loadPostMenu, { ssr: false });
export const StickerSheet = dynamic(loadStickerSheet, { ssr: false });

let warmed = false;
/** Fetch the tap-only pieces once the page has settled. */
export function warmUp() {
  if (warmed || typeof window === "undefined") return;
  warmed = true;
  const go = () => void Promise.all([loadLightbox(), loadPostMenu(), loadStickerSheet()]).catch(() => (warmed = false));
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 3000 });
  else setTimeout(go, 1500);
}
