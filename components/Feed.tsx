"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { loadMore } from "@/app/actions/posts";
import { periodFor } from "@/lib/age";
import type { FeedPost } from "@/lib/types";
import { PostCard } from "./PostCard";
import { PushNudge } from "./PushNudge";
import { usePullToRefresh } from "./usePullToRefresh";
import { Spinner } from "./ui";
import { EmptyState } from "./lp";
import { MomentsHeader } from "./MomentsHeader";
import { Pending } from "./Pending";
import { OpeningPile } from "./OpeningPile";
import { Lightbox, PostMenu } from "./lazy";
import { intro } from "@/lib/intro";

type Props = { initial: FeedPost[]; more: boolean; pending?: FeedPost[]; reviewers?: string; babyName: string; birth: string | null; isParent: boolean; highlight?: string };

export function Feed({ initial, more: initialMore, pending = [], reviewers = "the parents", babyName, birth, isParent, highlight }: Props) {
  const router = useRouter();
  const [posts, setPosts] = useState(initial);
  const [more, setMore] = useState(initialMore);
  const [loading, startLoading] = useTransition();
  const [open, setOpen] = useState<{ post: FeedPost; index: number } | null>(null);
  const [synced, setSynced] = useState<{ id: string; index: number } | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  // Opening the app plays the pile hand-off once; later visits to the feed skip it.
  const [opening, setOpening] = useState(() => !intro.played && initial.some((p) => p.media.length > 0));
  const [slap, setSlap] = useState(false);
  const [editingId, setEditing] = useState<string | null>(null);
  const editing = posts.find((x) => x.id === editingId) ?? null;
  const [menuOpen, setMenuOpen] = useState(false);
  const firstPrint = useRef<HTMLDivElement>(null);
  useEffect(() => {
    intro.played = true;
  }, []);
  const opened = useCallback(() => {
    setOpening(false);
    setSlap(true);
  }, []);

  // A refresh from the server replaces the list (derived state, no effect).
  const [source, setSource] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    setPosts(initial);
    setMore(initialMore);
  }

  const refresh = useCallback(() => new Promise<void>((res) => (router.refresh(), setTimeout(res, 700))), [router]);
  const { pull, refreshing, progress } = usePullToRefresh(refresh);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || loading) return;
        const last = posts[posts.length - 1];
        if (!last) return;
        startLoading(async () => {
          const r = await loadMore(last.taken_at);
          setPosts((p) => [...p, ...r.posts.filter((x) => !p.some((y) => y.id === x.id))]);
          setMore(r.more);
        });
      },
      { rootMargin: "1200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [more, posts, loading]);

  const sections = useMemo(() => {
    const out: { key: string; big: string; small: string; posts: FeedPost[] }[] = [];
    for (const p of posts) {
      const s = periodFor(birth, p.taken_at);
      const last = out[out.length - 1];
      if (last?.key === s.key) last.posts.push(p);
      else out.push({ ...s, posts: [p] });
    }
    return out;
  }, [posts, birth]);

  const close = useCallback((index: number) => {
    setOpen((o) => {
      if (o) setSynced({ id: o.post.id, index });
      return null;
    });
  }, []);

  let n = 0;
  // Posted in the last two weeks: the age at the top already says when this is.
  const latestIsRecent = posts.length > 0 && isRecent(posts[0].taken_at);

  return (
    <main className="mx-auto max-w-md">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-paper" />

      {/* Pull-to-refresh indicator */}
      <motion.div className="pointer-events-none fixed inset-x-0 z-20 flex justify-center" style={{ top: "calc(env(safe-area-inset-top) + 8px)" }} animate={{ y: pull - 40, opacity: progress }} transition={{ type: "tween", duration: 0 }}>
        <span className="flex size-10 items-center justify-center rounded-full border-2 border-edge bg-paper-raised">
          {refreshing ? <Spinner className="size-4 text-ink" /> : <span className="block size-4 rounded-full border-2 border-ink" style={{ clipPath: `inset(0 ${100 - progress * 100}% 0 0)` }} />}
        </span>
      </motion.div>

      <motion.div animate={{ y: pull }} transition={pull ? { type: "tween", duration: 0 } : undefined}>
        <MomentsHeader babyName={babyName} birth={birth} view="prints" />
        <Pending posts={pending} isParent={isParent} reviewers={reviewers} />

        <PushNudge babyName={babyName} ready={!opening} />

        {posts.length === 0 && pending.length === 0 ? (
          <Empty isParent={isParent} babyName={babyName} />
        ) : (
          sections.map((s, si) => (
            <section key={s.key} aria-label={si === 0 && latestIsRecent ? "Latest" : undefined}>
              {/* The newest chapter sits right under the age at the top, so it needs no heading of its own.
                  Older chapters get one: they're how you find your way back through time. */}
              {!(si === 0 && latestIsRecent) && (
                <h2 className="sticky z-10 flex items-baseline gap-2 bg-paper px-4 pt-2 pb-3" style={{ top: "env(safe-area-inset-top)" }}>
                  <span className="t-title">{s.big}</span>
                  <span className="t-heading text-ink-muted">{s.small}</span>
                </h2>
              )}
              <div className="px-4 pt-3">
                {s.posts.map((p) => {
                  const i = n++;
                  return (
                    <PostCard
                      key={p.id}
                      post={p}
                      tilt={i === 0 ? "left" : i === 1 ? "right" : "none"}
                      deferred={i >= 2}
                      priority={i === 0}
                      fresh={p.id === highlight}
                      printRef={i === 0 ? firstPrint : undefined}
                      waiting={i === 0 && opening}
                      slap={i === 0 && slap}
                      onOpen={(index) => setOpen({ post: p, index })}
                      syncIndex={synced?.id === p.id ? synced.index : undefined}
                      onMenu={isParent ? () => (setEditing(p.id), setMenuOpen(true)) : undefined}
                    />
                  );
                })}
              </div>
            </section>
          ))
        )}

        <div ref={sentinel} className="flex h-24 items-center justify-center text-ink-muted">
          {loading && <Spinner />}
          {!more && posts.length > 3 && <span className="t-body">That&apos;s everything, from the very beginning.</span>}
        </div>
      </motion.div>

      {isParent && (
        <PostMenu
          post={editing}
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          birth={birth}
          babyName={babyName}
          onDeleted={() => {
            setPosts((all) => all.filter((x) => x.id !== editingId));
            router.refresh();
          }}
        />
      )}
      {opening && <OpeningPile posts={posts} target={firstPrint} onDone={opened} />}
      <AnimatePresence>{open && <Lightbox key={open.post.id} post={open.post} index={open.index} onClose={close} />}</AnimatePresence>
    </main>
  );
}

function isRecent(at: string) {
  return new Date().getTime() - new Date(at).getTime() < 14 * 86_400_000;
}

/** Empty feed: the system's EmptyState, two taped photo slots waiting. The add button below stays the primary. */
function Empty({ isParent, babyName }: { isParent: boolean; babyName: string }) {
  return isParent ? (
    <EmptyState
      title="No moments yet"
      body="The first photo is the hardest. Everyone you invite will see it here."
      action={
        <Link href="/new" className="lp-btn lp-btn--secondary lp-btn--md">
          Add a moment
        </Link>
      }
    />
  ) : (
    <EmptyState title="No moments yet" body={`New photos of ${babyName} will show up here.`} />
  );
}
