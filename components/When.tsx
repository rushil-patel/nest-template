"use client";

import { useSyncExternalStore } from "react";
import { whenLabel } from "@/lib/age";

const noop = () => () => {};

/**
 * A moment's date on the mat. Relative words ("Yesterday") depend on the viewer's own day and time zone,
 * so the server and the first paint show the plain date and the browser swaps in the relative one.
 */
export function When({ at }: { at: string }) {
  const here = useSyncExternalStore(noop, () => true, () => false);
  const text = here ? whenLabel(at) : new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return (
    <time dateTime={at} suppressHydrationWarning>
      {text}
    </time>
  );
}
