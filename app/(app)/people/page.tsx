import type { Metadata } from "next";
import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signMany } from "@/lib/media";
import { callName, relationLine } from "@/lib/people";
import type { Profile } from "@/lib/types";
import { PeopleView, type Group, type Row, type OpenInvite, type Gone } from "./PeopleView";

function daysAgo(n: number) {
  return new Date(Date.now() - n * 864e5).toISOString();
}

export const metadata: Metadata = { title: "People" };

export default async function People() {
  const me = await requireMe();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").is("removed_at", null).order("created_at");
  const all = (data ?? []) as Profile[];
  const urls = await signMany(all.map((p) => p.avatar_key ?? ""));
  const parents = all.filter((p) => p.role === "parent");

  const row = (p: Profile): Row => ({
    id: p.id,
    name: p.display_name,
    call: callName(p),
    line: relationLine(p, parents),
    avatar: p.avatar_key ? urls.get(p.avatar_key) ?? null : null,
    circle: p.circle,
    relationship: p.relationship ?? "",
    nickname: p.nickname ?? "",
    side_of: p.side_of,
    parent: p.role === "parent",
    canShare: p.can_share,
    me: p.id === me.id,
  });

  const guests = all.filter((p) => p.role !== "parent");
  const groups: Group[] = [
    { key: "parents", title: "Parents", people: parents.map(row) },
    ...parents.map((par) => ({ key: par.id, title: `${callName(par)}'s side`, people: guests.filter((g) => g.side_of === par.id).map(row) })),
    { key: "family", title: "Family", people: guests.filter((g) => !g.side_of && g.circle === "family").map(row) },
    { key: "friends", title: "Friends", people: guests.filter((g) => !g.side_of && g.circle !== "family").map(row) },
  ].filter((g) => g.people.length);

  let invites: OpenInvite[] = [];
  let removed: Gone[] = [];
  if (me.role === "parent") {
    const { data: gone } = await supabase.from("profiles").select("*").not("removed_at", "is", null).order("removed_at", { ascending: false });
    removed = ((gone ?? []) as Profile[]).map((p) => ({ id: p.id, call: callName(p), line: relationLine(p, parents) }));

    const { data: inv } = await supabase
      .from("invites")
      .select("id, display_name, nickname, relationship, email, expires_at")
      .is("claimed_at", null)
      .is("revoked_at", null)
      // Expired ones stay for a month so a new link can be sent.
      .gt("expires_at", daysAgo(30))
      .order("created_at", { ascending: false });
    invites = (inv ?? []).map((i) => ({ id: i.id, label: i.display_name || i.nickname || i.email || i.relationship || "Someone", relationship: i.relationship, expires_at: i.expires_at }));
  }

  return (
    <PeopleView
      groups={groups}
      count={all.length}
      isParent={me.role === "parent"}
      parents={parents.map((p) => ({ id: p.id, name: callName(p) }))}
      invites={invites}
      removed={removed}
    />
  );
}
