import type { Metadata } from "next";
import { requireMe } from "@/lib/auth";
import { loadSettings } from "@/lib/feed";
import { signGet } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { relationLine } from "@/lib/people";
import type { Profile } from "@/lib/types";
import { MeView } from "./MeView";

export const metadata: Metadata = { title: "You" };

export default async function Me() {
  const me = await requireMe();
  const supabase = await createClient();
  const isParent = me.role === "parent";
  const [settings, { data: parents }, { data: backup }] = await Promise.all([
    loadSettings(),
    supabase.from("profiles").select("id, display_name, nickname").eq("role", "parent"),
    isParent ? supabase.from("backup_status").select("ran_at, ok, photos, remaining, note").eq("id", 1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return (
    <MeView
      name={me.display_name}
      nickname={me.nickname ?? ""}
      line={relationLine(me, (parents ?? []) as Pick<Profile, "id" | "display_name" | "nickname">[])}
      avatar={me.avatar_key ? await signGet(me.avatar_key) : null}
      isParent={isParent}
      weeklyEmail={me.weekly_email}
      backup={backup ?? null}
      babyName={settings.baby_name}
      birth={settings.birth_date ?? ""}
    />
  );
}
