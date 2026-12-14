"use client";

type View = "prints" | "gallery" | "flipbook";

import Link from "next/link";
import { ageCount } from "@/lib/age";
import { AgeCounter } from "./lp";
import { IconFlip, IconGrid, IconLetter, IconPrints } from "./icons";

/** Name and age today, with the switch between the feed of prints and the gallery of every photo. */
export function MomentsHeader({ babyName, birth, view }: { babyName: string; birth: string | null; view: View }) {
  const count = birth ? ageCount(birth, new Date()) : null;
  return (
    <header className="pt-safe px-4">
      <div className="flex items-start justify-between gap-3 pt-12">
        <h1 className="t-display-lg min-w-0 break-words">{babyName}</h1>
        <div className="mt-1 flex shrink-0 items-center gap-2">
          <Link href="/letters" aria-label={`Letters to ${babyName}`} className="flex size-11 items-center justify-center rounded-full border-2 border-line bg-paper-raised text-ink">
            <IconLetter className="size-5" />
          </Link>
          <ViewSwitch view={view} />
        </div>
      </div>
      {count ? <AgeCounter className="mt-2 mb-8" value={count.value} unit={count.unit} suffix={count.suffix} note={count.value === 0 && count.suffix ? "hello, world" : undefined} /> : <div className="mb-8" />}
    </header>
  );
}

function ViewSwitch({ view }: { view: View }) {
  const item = (to: View, href: string, label: string, Icon: typeof IconGrid) => {
    const on = view === to;
    return (
      <Link
        href={href}
        replace
        scroll={false}
        aria-label={label}
        aria-current={on ? "page" : undefined}
        className={`flex size-10 items-center justify-center rounded-full transition-colors duration-150 ${on ? "bg-ink text-paper" : "text-ink-muted"}`}
      >
        <Icon className="size-5" />
      </Link>
    );
  };
  return (
    <nav aria-label="View" className="flex shrink-0 gap-0.5 rounded-full border-2 border-line bg-paper-raised p-0.5">
      {item("prints", "/", "Moments as prints", IconPrints)}
      {item("gallery", "/gallery", "All photos as a grid", IconGrid)}
      {item("flipbook", "/flipbook", "Monthly portraits as a flipbook", IconFlip)}
    </nav>
  );
}
