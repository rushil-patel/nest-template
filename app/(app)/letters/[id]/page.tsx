import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { loadSettings } from "@/lib/feed";
import { loadLetter, parentsLine } from "@/lib/letterStore";
import { LetterView } from "./LetterView";

export const metadata: Metadata = { title: "Letter" };

export default async function LetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe();
  const isParent = me.role === "parent";
  const [{ letter, envelope, today }, settings, parents] = await Promise.all([loadLetter(id, me.id), loadSettings(), parentsLine(isParent)]);
  if (!envelope) notFound();
  return <LetterView envelope={envelope} letter={letter} today={today} parents={parents} name={settings.baby_name} isParent={isParent} />;
}
