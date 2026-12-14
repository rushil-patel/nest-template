"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps Activity, the unread badge and the feed current without a reload:
 * refreshes when the app comes back to the foreground, and when a push arrives while it's open.
 */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (Date.now() - last < 2000) return;
      last = Date.now();
      router.refresh();
    };
    const onVisible = () => document.visibilityState === "visible" && refresh();
    const onMessage = (e: MessageEvent) => e.data?.type === "nest:refresh" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [router]);
  return null;
}
