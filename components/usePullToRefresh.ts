"use client";

import { useEffect, useState } from "react";

/** Native-style pull to refresh: pull at the top of the page past the threshold, then let go. */
export function usePullToRefresh(onRefresh: () => Promise<unknown> | void, threshold = 72) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let startY: number | null = null;
    let dist = 0;
    const down = (e: TouchEvent) => {
      if (window.scrollY <= 0 && !refreshing && !document.body.style.overflow) startY = e.touches[0].clientY;
    };
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0) return setPull((dist = 0));
      dist = Math.min(140, dy * 0.5);
      setPull(dist);
    };
    const up = async () => {
      if (startY === null) return;
      startY = null;
      if (dist >= threshold) {
        setRefreshing(true);
        setPull(threshold);
        navigator.vibrate?.(10);
        await onRefresh();
        setRefreshing(false);
      }
      setPull((dist = 0));
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [onRefresh, refreshing, threshold]);

  return { pull, refreshing, progress: Math.min(1, pull / threshold) };
}
