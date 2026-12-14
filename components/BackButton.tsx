"use client";

import { useRouter } from "next/navigation";
import { IconBack } from "./icons";

/** Back to wherever you came from, or to fallback when the page was opened directly. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button onClick={() => (history.length > 1 ? router.back() : router.push(fallback))} className="flex size-12 items-center justify-center rounded-[14px]" aria-label="Back">
      <IconBack className="size-6" />
    </button>
  );
}
