import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { loadSettings } from "@/lib/feed";
import { dayAfter, occasions } from "@/lib/letters";
import { loadLetter, privacyLine } from "@/lib/letterStore";
import { LetterWriter } from "../../LetterWriter";

export const metadata: Metadata = { title: "Change your letter" };

export default async function EditLetter({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe();
  const [{ letter, today }, settings, privacy] = await Promise.all([loadLetter(id, me.id), loadSettings(), privacyLine(me.role === "parent")]);
  if (!letter) notFound();
  if (!letter.mine || letter.open) redirect(`/letters/${id}`);
  return (
    <LetterWriter
      name={settings.baby_name}
      occasions={occasions(settings.birth_date, today)}
      tomorrow={dayAfter(today)}
      privacy={privacy}
      initial={{ id, body: letter.body ?? "", occasion: letter.occasion, openOn: letter.openOn, audio: letter.audio, audioSeconds: letter.audioSeconds }}
    />
  );
}
