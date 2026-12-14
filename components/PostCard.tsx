"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { setSticker } from "@/app/actions/social";
import type { FeedPost } from "@/lib/types";
import { callName } from "@/lib/people";
import { Avatar } from "./Avatar";
import { HeartBurst } from "./Heart";
import { StickerRow, stickerLine } from "./Stickers";
import { SeenLine, useSeen } from "./Seen";
import { StickerSheet } from "./lazy";
import { PER_POST } from "@/lib/stickers";
import { MediaImage } from "./MediaImage";
import { When } from "./When";
import { PhotoCard, Sticker } from "./lp";
import { IconChat, IconPlay, IconMore } from "./icons";

/** Handwriting is for short phrases only: one line on the mat, at most five words. */
/** Prints keep the photo's own shape, between 4:5 and 5:4. */
export function printRatio(post: FeedPost) {
  const first = post.media[0];
  return first ? Math.min(1.25, Math.max(0.8, first.width / first.height)) : 1;
}

export function isShort(caption: string | null) {
  if (!caption) return false;
  return !caption.includes("\n") && caption.length <= 32 && caption.trim().split(/\s+/).length <= 5;
}

type Props = {
  post: FeedPost;
  onOpen: (i: number) => void;
  syncIndex?: number;
  onChange?: (p: FeedPost) => void;
  showComments?: boolean;
  /** Neighbours lean apart; in a long list only the first two lean at all. */
  tilt?: "left" | "right" | "none";
  /** True when this print was just added: it drops onto the page and its sticker is slapped on. */
  fresh?: boolean;
  /** The opening pile measures the print through this and lands its bottom card on it. */
  printRef?: React.Ref<HTMLDivElement>;
  /** Hidden while the opening pile is still in the air. */
  waiting?: boolean;
  /** Slap the milestone sticker on (after the pile hands this print over). */
  slap?: boolean;
  /** Parents get a "…" button that opens the post's edit sheet. */
  onMenu?: () => void;
  /** The top of the feed: its first photo is the page's main image, so it loads first. */
  priority?: boolean;
  /** Waiting for review: no hearts yet (nobody else can see it). */
  waitingReview?: boolean;
  /** Far down the feed: skip laying out and painting this post until it nears the screen. */
  deferred?: boolean;
};

export function PostCard({ post, onOpen, syncIndex, onChange, showComments = true, tilt = "none", fresh, printRef, waiting, slap, onMenu, deferred, priority, waitingReview }: Props) {
  const [state, setState] = useState(post);
  const [index, setIndex] = useState(0);
  const [burst, setBurst] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const [source, setSource] = useState(post);
  if (source !== post) {
    setSource(post);
    setState(post);
  }
  useEffect(() => {
    if (syncIndex === undefined || !scroller.current) return;
    scroller.current.scrollLeft = syncIndex * scroller.current.clientWidth;
  }, [syncIndex]);

  const ratio = printRatio(post);

  const [book, setBook] = useState(false);
  const [bookUsed, setBookUsed] = useState(false);
  const [stickerError, setStickerError] = useState<string | null>(null);

  /** Put a sticker on (or take yours off), straight away; undone if the server says no. */
  const openBook = () => {
    setBookUsed(true);
    setBook(true);
  };
  const toggle = (id: string, on: boolean) => {
    const current = state.stickers.find((s) => s.id === id);
    if (on === !!current?.mine) return;
    const mineCount = state.stickers.filter((s) => s.mine).length;
    if (on && mineCount >= PER_POST) return setStickerError("Three stickers each per moment. Tap one of yours to take it off.");
    setStickerError(null);
    if (on && navigator.vibrate) navigator.vibrate(8);
    const stickers = on
      ? current
        ? state.stickers.map((s) => (s.id === id ? { ...s, count: s.count + 1, mine: true } : s))
        : [...state.stickers, { id, count: 1, mine: true }]
      : state.stickers.map((s) => (s.id === id ? { ...s, count: s.count - 1, mine: false } : s)).filter((s) => s.count > 0);
    const stillMine = stickers.some((s) => s.mine);
    const stickerBy = stillMine ? (state.stickerBy.includes("You") ? state.stickerBy : ["You", ...state.stickerBy]) : state.stickerBy.filter((n) => n !== "You");
    const before = state;
    const next = { ...state, stickers, stickerBy };
    setState(next);
    onChange?.(next);
    setSticker(post.id, id, on).then((r) => {
      if (r.ok) return;
      setState(before);
      onChange?.(before);
      setStickerError(r.error);
    });
  };

  const tap = (i: number, now: number) => {
    if (now - lastTap.current < 280) {
      clearTimeout(tapTimer.current);
      lastTap.current = 0;
      setBurst((b) => b + 1);
      toggle("heart", true);
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => onOpen(i), 280);
  };

  const line = stickerLine(state.stickerBy);
  // seenBy only comes for parents; everyone else's looks are what it counts.
  const article = useRef<HTMLElement>(null);
  useSeen(article, post.id, post.seenBy === null && post.status === "published");
  const seenLine = post.seenBy && post.status === "published" ? <SeenLine postId={post.id} seen={post.seenBy} /> : null;
  const onMat = isShort(post.caption);

  return (
    <article
      ref={article}
      // Untilted posts only: content-visibility clips overflow, so the sticker gets 20px of headroom.
      className={deferred ? "-mt-5 pt-5 pb-8 [contain-intrinsic-size:auto_640px] [content-visibility:auto]" : "pb-8"}
    >
      <div ref={printRef} className="relative isolate" style={waiting ? { visibility: "hidden" } : undefined}>
        <PhotoCard tilt={tilt} tape={post.milestone ? "coral" : post.author.role === "member" ? "sky" : "sunny"} animate={fresh} width="100%" caption={onMat ? post.caption : undefined} date={<When at={post.taken_at} />}>
          <div className="relative">
            <div
              ref={scroller}
              className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[2px]"
              style={{ aspectRatio: ratio }}
              onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
            >
              {post.media.map((m, i) => (
                <button key={m.id} className="relative h-full w-full shrink-0 snap-center" onClick={(e) => tap(i, e.timeStamp)} aria-label={m.kind === "video" ? "Play video" : "Open photo"}>
                  <MediaImage m={m} layoutId={`m-${m.id}`} className="size-full" priority={priority && i === 0} />
                  {m.kind === "video" && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex size-16 items-center justify-center rounded-full border-2 border-mat bg-on-mat/60 text-mat">
                        <IconPlay className="ml-1 size-7" />
                      </span>
                      {m.duration_s && (
                        <span className="t-meta absolute right-2 bottom-2 rounded-full bg-mat px-2 py-0.5 text-on-mat">0:{String(Math.round(m.duration_s)).padStart(2, "0")}</span>
                      )}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <HeartBurst show={burst} />
            {post.media.length > 1 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
                {post.media.map((m, i) => (
                  <motion.span key={m.id} className="h-1.5 rounded-full bg-mat shadow-[0_1px_2px_rgb(45_42_50/0.4)]" animate={{ width: i === index ? 16 : 6, opacity: i === index ? 1 : 0.6 }} transition={{ duration: 0.14 }} />
                ))}
              </div>
            )}
          </div>
        </PhotoCard>
        {post.milestone && (
          <Sticker color="coral" shape={post.milestone.length <= 14 ? "round" : "pill"} animate={fresh || slap} delay={fresh ? 260 : undefined} className="absolute -top-4 -right-1 z-20">
            {post.milestone}
          </Sticker>
        )}
      </div>

      <div className="px-1 pt-4">
        {post.caption && !onMat && <p className="selectable t-body-lg mb-2 whitespace-pre-line">{post.caption}</p>}

        {/* Once a moment has stickers they get a line of their own, so a busy one never crowds the row below. */}
        {!waitingReview && state.stickers.length > 0 && (
          <div className="mb-1">
            <StickerRow stickers={state.stickers} onToggle={toggle} onOpenBook={openBook} />
            {line && <p className="t-body -mt-1 text-ink-muted">{line}</p>}
            {seenLine}
            {stickerError && <p className="t-body text-coral-ink" role="alert">{stickerError}</p>}
          </div>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            {!waitingReview && state.stickers.length === 0 && <StickerRow stickers={[]} onToggle={toggle} onOpenBook={openBook} />}
            {showComments && (
              <Link href={`/p/${post.id}#comments`} className="flex h-12 items-center gap-1.5 px-2" aria-label="Comments">
                <IconChat className="size-6" />
                {post.comments > 0 && <span className="t-label tabular-nums">{post.comments}</span>}
              </Link>
            )}
          </div>
          <span className="t-body flex items-center gap-2 text-ink-muted">
            {callName(post.author)}
            <Avatar name={post.author.display_name} src={post.author.avatar} size={28} />
            {onMenu && (
              <button onClick={onMenu} className="-mr-2 flex size-12 items-center justify-center rounded-[14px] text-ink" aria-label="Edit post">
                <IconMore className="size-6" />
              </button>
            )}
          </span>
        </div>
        {!(state.stickers.length > 0 && !waitingReview) && seenLine}
        {/* With no stickers yet, the + sits in this row, so an error from it shows here. */}
        {stickerError && state.stickers.length === 0 && <p className="t-body text-coral-ink" role="alert">{stickerError}</p>}
        {!waitingReview && bookUsed && <StickerSheet open={book} onClose={() => setBook(false)} stickers={state.stickers} onToggle={toggle} />}
      </div>
    </article>
  );
}
