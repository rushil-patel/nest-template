import type { Metadata } from "next";
import { requireMe } from "@/lib/auth";
import { loadSettings } from "@/lib/feed";
import { dayAfter, occasions, todayIn } from "@/lib/letters";
import { privacyLine, tz } from "@/lib/letterStore";
import { LetterWriter } from "../LetterWriter";

export const metadata: Metadata = { title: "Write a letter" };

export default async function NewLetter() {
  const me = await requireMe();
  const [settings, privacy] = await Promise.all([loadSettings(), privacyLine(me.role === "parent")]);
  const today = todayIn(tz());
  return <LetterWriter name={settings.baby_name} occasions={occasions(settings.birth_date, today)} tomorrow={dayAfter(today)} privacy={privacy} />;
}
