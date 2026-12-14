import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { loadSettings } from "@/lib/feed";
import { createClient } from "@/lib/supabase/server";
import { Composer } from "./Composer";

export const metadata: Metadata = { title: "New moment" };

export default async function NewPost() {
  const me = await requireMe();
  if (me.role !== "parent" && !me.can_share) redirect("/");
  const supabase = await createClient();
  const [settings, { data: parents }] = await Promise.all([loadSettings(), supabase.from("profiles").select("display_name, nickname").eq("role", "parent").is("removed_at", null).order("created_at")]);
  const reviewers = (parents ?? []).map((p) => p.display_name.split(" ")[0]).join(" and ");
  return <Composer babyName={settings.baby_name} birth={settings.birth_date} guest={me.role !== "parent"} reviewers={reviewers || "the parents"} />;
}
