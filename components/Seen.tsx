"use client";

import { useEffect, useState, type RefObject } from "react";
import { markSeen, notYetSeen } from "@/app/actions/seen";
import { timeAgo } from "@/lib/time";
import type { Seen } from "@/lib/types";
import { Sheet } from "./Sheet";
import { Label } from "./ui";

/*
  A moment counts as seen once most of it has been on screen for a moment: a quick scroll past doesn't count.
  Sightings are gathered and sent together, once per moment per visit.
*/
const LOOK_MS = 1200;
const sent = new Set<string>();
const queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  const ids = [...queue];
  queue.clear();
  if (ids.length) markSeen(ids).catch(() => ids.forEach((id) => sent.delete(id)));
}

function note(id: string) {
  if (sent.has(id)) return;
  sent.add(id);
  queue.add(id);
  timer ??= setTimeout(flush, 1500);
}

if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());

/** Notes the moment as seen when it's had a proper look. Off for parents. */
export function useSeen(el: RefObject<Element | null>, postId: string, enabled: boolean) {
  useEffect(() => {
    const node = el.current;
    if (!enabled || !node || sent.has(postId)) return;
    let wait: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          wait ??= setTimeout(() => {
            note(postId);
            io.disconnect();
          }, LOOK_MS);
        } else if (wait) {
          clearTimeout(wait);
          wait = null;
        }
      },
      // Most of the moment, or most of the screen for a tall one.
      { threshold: [0.6], rootMargin: "-10% 0px -10% 0px" },
    );
    io.observe(node);
    return () => {
      io.disconnect();
      if (wait) clearTimeout(wait);
    };
  }, [el, postId, enabled]);
}

/** Opening a moment's own page counts straight away. */
export function useSeenNow(postId: string, enabled: boolean) {
  useEffect(() => {
    if (enabled) note(postId);
  }, [postId, enabled]);
}

function seenLine(seen: Seen[]) {
  const names = seen.map((s) => s.name);
  if (!names.length) return "No one's looked yet";
  if (names.length === 1) return `Seen by ${names[0]}`;
  if (names.length === 2) return `Seen by ${names[0]} and ${names[1]}`;
  return `Seen by ${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

/** For parents: one quiet line under the stickers. Tap it for everyone who has, and hasn't, looked. */
export function SeenLine({ postId, seen }: { postId: string; seen: Seen[] }) {
  const [open, setOpen] = useState(false);
  const [notYet, setNotYet] = useState<string[] | null>(null);
  const show = () => {
    setOpen(true);
    notYetSeen(postId).then(setNotYet, () => setNotYet([]));
  };
  return (
    <>
      <button onClick={show} className="t-body -mx-1 block min-h-8 rounded-[8px] px-1 text-left text-ink-muted active:bg-kraft/40">
        {seenLine(seen)}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Who's seen it" tape="sky">
        <div className="space-y-6">
          <div>
            <Label>Seen</Label>
            {seen.length ? (
              <ul className="mt-1 divide-y-2 divide-line">
                {seen.map((s) => (
                  <li key={s.id} className="t-body flex justify-between py-2.5">
                    <span>{s.name}</span>
                    <span className="text-ink-muted">{timeAgo(s.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-body mt-1 text-ink-muted">No one yet.</p>
            )}
          </div>
          <div>
            <Label>Not yet</Label>
            {notYet === null ? (
              <div className="mt-2 h-5 w-40 rounded-full bg-kraft" />
            ) : notYet.length ? (
              <p className="t-body mt-1">{notYet.join(", ")}</p>
            ) : (
              <p className="t-body mt-1 text-ink-muted">Everyone who can see it has.</p>
            )}
          </div>
          <p className="t-body text-ink-muted">Only you two can see this. Guests can&apos;t see who else has looked.</p>
        </div>
      </Sheet>
    </>
  );
}
