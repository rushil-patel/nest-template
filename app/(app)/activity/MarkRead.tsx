"use client";

import { useEffect } from "react";
import { markAllRead } from "@/app/actions/social";

/** Opening Activity counts as reading it; the unread dots stay visible for this visit. */
export function MarkRead() {
  useEffect(() => {
    const t = setTimeout(() => {
      markAllRead();
      navigator.clearAppBadge?.().catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
  }, []);
  return null;
}
