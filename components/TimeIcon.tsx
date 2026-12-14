"use client";

import { useEffect } from "react";
import { iconFor, lookFor } from "@/lib/look";

/**
 * The browser tab icon follows the time of day on the viewer's own clock. (A Home Screen icon can't change once
 * installed: iPhone and Android keep the one from when it was added.)
 */
export function TimeIcon() {
  useEffect(() => {
    const set = () => {
      const look = lookFor(new Date().getHours());
      for (const [rel, px] of [["icon", 32], ["apple-touch-icon", 180]] as const) {
        let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
        if (!link) {
          link = document.createElement("link");
          link.rel = rel;
          document.head.appendChild(link);
        }
        const href = iconFor(look, px);
        if (!link.href.endsWith(href)) link.href = href;
      }
    };
    set();
    const id = setInterval(set, 5 * 60_000);
    document.addEventListener("visibilitychange", set);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", set);
    };
  }, []);
  return null;
}
