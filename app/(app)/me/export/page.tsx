import type { Metadata } from "next";
import { requireParent } from "@/lib/auth";
import { loadExport } from "@/lib/exportList";
import { loadSettings } from "@/lib/feed";
import { createClient } from "@/lib/supabase/server";
import { ExportView } from "./ExportView";

export const metadata: Metadata = { title: "Download everything" };

export default async function ExportPage() {
  await requireParent();
  const supabase = await createClient();
  const [months, settings, { data: backup }] = await Promise.all([loadExport(), loadSettings(), supabase.from("backup_status").select("ran_at, ok, photos, remaining, note").eq("id", 1).maybeSingle()]);
  return (
    <ExportView
      babyName={settings.baby_name}
      months={months.map((m) => ({ key: m.key, label: m.label, photos: m.files.filter((f) => !/\.(mp4|mov)$/i.test(f.name)).length, videos: m.files.filter((f) => /\.(mp4|mov)$/i.test(f.name)).length }))}
      backup={backup ?? null}
    />
  );
}
