"use client";

import { usePathname } from "next/navigation";
import { intro } from "@/lib/intro";
import { BlankPrint, PrintPile } from "@/components/PrintPile";

const TAPES = ["sunny", "sky", "coral", "sprout"] as const;

export default function Loading() {
  const path = usePathname();
  // Opening the app: blank prints start falling into a pile while the moments load.
  if (path === "/" && !intro.played) return <PrintPile cards={TAPES.map((t) => <BlankPrint key={t} tape={t} />)} />;

  return (
    <main className="pt-safe mx-auto max-w-md px-4" aria-busy="true">
      <div className="mt-12 h-11 w-1/2 rounded-[8px] bg-kraft" />
      <div className="mt-4 mb-10 h-6 w-44 rounded-[8px] bg-kraft" />
      <div className="h-40 rounded-[14px] bg-kraft" />
    </main>
  );
}
