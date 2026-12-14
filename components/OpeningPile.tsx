"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { FeedPost } from "@/lib/types";
import { hashToDataURL } from "@/lib/image";
import { When } from "./When";
import { intro } from "@/lib/intro";
import { PhotoCard } from "./lp";
import { isShort, printRatio } from "./PostCard";
import { BlankPrint, clearPileClock, PILE, PILE_LANDED, PILE_SCALE, pileElapsed, PrintPile } from "./PrintPile";

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN = "cubic-bezier(0.55, 0, 1, 0.45)";
const EASE_PAGE = "cubic-bezier(0.65, 0, 0.35, 1)";

const at = (dx: number, dy: number, rot: number, scale: number) => `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${scale})`;

/** A print of a post, drawn exactly like the feed's PhotoCard so the hand-off is invisible. */
function Print({ post, full }: { post: FeedPost; full?: boolean }) {
  const m = post.media[0];
  const ph = hashToDataURL(m.thumbhash);
  return (
    <PhotoCard
      tilt="none"
      tape={post.milestone ? "coral" : post.author.role === "member" ? "sky" : "sunny"}
      width="100%"
      caption={full && isShort(post.caption) ? post.caption : undefined}
      // The same words as the feed's print ("Today", "Yesterday"...), switched in at hydration like the feed's.
      date={<When at={post.taken_at} />}
    >
      <div className="overflow-hidden rounded-[2px] bg-sky-soft" style={{ aspectRatio: printRatio(post), backgroundImage: ph ? `url(${ph})` : undefined, backgroundSize: "cover" }}>
        <img src={m.thumb} alt="" draggable={false} className="size-full object-cover" />
      </div>
    </PhotoCard>
  );
}

/**
 * Opening the app: the newest prints have fallen into a pile (the loading screen started that);
 * the bottom one, the newest moment, slides out from under the pile and settles into its place
 * at the top of the feed while the rest of the pile lifts away.
 */
export function OpeningPile({ posts, target, onDone }: { posts: FeedPost[]; target: RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const pile = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
    const done = useRef(false);

  // The animations are left holding their last frame: cancelling them would snap the prints back into the
  // pile (and the paper back over the feed) for a frame before React removes the overlay. Unmounting ends them.
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    document.body.style.overflow = "";
    clearPileClock();
    intro.played = true;
    onDone();
  }, [onDone]);

  useEffect(() => {
    const el = pile.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
    document.body.style.overflow = "hidden";
    window.scrollTo(0, 0);

    const go = () => {
      const cards = [...el.querySelectorAll<HTMLElement>("[data-pile]")];
      const card = cards[0];
      const goal = target.current;
      if (!card || !goal) return finish();

      // Where the print should end up, relative to the pile's anchor point.
      const box = el.getBoundingClientRect();
      const r = goal.getBoundingClientRect();
      const tx = r.left + r.width / 2 - (box.left + box.width / 2);
      const ty = r.top + r.height / 2 - (box.top + box.height * 0.44);
      const scale = goal.offsetWidth / card.offsetWidth;
      const p = PILE[0];
      const out = p.dx + card.offsetWidth * PILE_SCALE * 0.3;

      cards.forEach((c) => (c.style.animation = "none"));

      // Slide out from under the pile, then glide into place with the feed's lean (tilt-left).
      const slide = card.animate(
        [
          { transform: at(p.dx, p.dy, p.rot, PILE_SCALE), easing: EASE_OUT },
          { transform: at(out, p.dy + 18, 4, PILE_SCALE), offset: 0.34, easing: EASE_PAGE },
          { transform: at(tx, ty, -2, scale) },
        ],
        { duration: 820, fill: "forwards" },
      );

      // The rest of the pile lifts away once the bottom print is out.
      cards.slice(1).forEach((c, i) => {
        const q = PILE[i + 1];
        c.animate(
          [
            { transform: at(q.dx, q.dy, q.rot, PILE_SCALE), opacity: 1 },
            { transform: at(q.dx, q.dy - 48, q.rot, PILE_SCALE), opacity: 0 },
          ],
          { duration: 200, delay: 300 + i * 40, easing: EASE_IN, fill: "forwards" },
        );
      });
      bg.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 380, easing: EASE_OUT, fill: "forwards" });

      slide.finished.then(finish, () => {});
    };

    // Let the pile finish landing (it may have started on the loading screen), then a short beat. The feed's
    // own photo must be decoded by then too, so it's already painted when the moving print hands over to it
    // (waits at most a second and a half on a slow connection).
    let cancelled = false;
    const img = target.current?.querySelector("img");
    const ready = img ? Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    const landed = new Promise((r) => setTimeout(r, Math.max(0, PILE_LANDED - pileElapsed()) + 160));
    Promise.all([ready, landed]).then(() => !cancelled && go());
    return () => {
      cancelled = true;
    };
  }, [target, finish]);

  const cards = PILE.map((_, i) => {
    const post = posts[i];
    if (post?.media.length) return <Print key={post.id} post={post} full={i === 0} />;
    return <BlankPrint key={`blank-${i}`} tape={(["sunny", "sky", "coral", "sprout"] as const)[i]} />;
  });

  // A tap skips straight to the feed.
  return <PrintPile ref={pile} bgRef={bg} cards={cards} onSkip={finish} />;
}
