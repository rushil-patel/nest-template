import type { Metadata } from "next";
import { requireMe } from "@/lib/auth";
import { loadGallery, loadPortraits, loadSettings } from "@/lib/feed";
import { todayIn } from "@/lib/letters";
import { tz } from "@/lib/letterStore";
import { monthsOld } from "@/lib/portraits";
import { Flipbook } from "@/components/Flipbook";

export const metadata: Metadata = { title: "Flipbook" };

export default async function FlipbookPage() {
  const me = await requireMe();
  const isParent = me.role === "parent";
  const [settings, portraits, photos] = await Promise.all([loadSettings(), loadPortraits(), isParent ? loadGallery() : Promise.resolve([])]);
  const current = settings.birth_date ? monthsOld(settings.birth_date, todayIn(tz())) : -1;
  return <Flipbook portraits={portraits} name={settings.baby_name} birth={settings.birth_date} current={current} isParent={isParent} photos={photos} tz={tz()} />;
}
