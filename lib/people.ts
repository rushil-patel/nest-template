import type { Person, Profile } from "./types";

/** What the baby's family calls this person: their nickname, else their first name. */
export function callName(p: Pick<Profile, "display_name" | "nickname">) {
  return p.nickname?.trim() || p.display_name.trim().split(/\s+/)[0];
}

export function initials(p: Pick<Profile, "display_name">) {
  const parts = p.display_name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** "Grandma on Priya's side", "Close friend", "Dad". */
export function relationLine(
  p: Pick<Profile, "role" | "relationship" | "side_of" | "circle">,
  parents: Pick<Profile, "id" | "display_name" | "nickname">[],
) {
  if (p.role === "parent") return p.relationship || "Parent";
  const rel = p.relationship || (p.circle === "family" ? "Family" : p.circle === "close" ? "Close friend" : "Friend");
  const side = parents.find((x) => x.id === p.side_of);
  return side ? `${rel} on ${callName(side)}'s side` : rel;
}

export function toPerson(p: Profile, avatar: string | null): Person {
  return {
    id: p.id,
    display_name: p.display_name,
    nickname: p.nickname,
    relationship: p.relationship,
    role: p.role,
    avatar,
  };
}

export const RELATIONSHIPS = [
  "Grandma", "Grandpa", "Aunt", "Uncle", "Cousin", "Great-grandma", "Great-grandpa",
  "Godparent", "Sibling", "Close friend", "Friend",
];
