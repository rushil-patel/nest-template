"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { deletePost } from "@/app/actions/posts";
import { callName } from "@/lib/people";
import type { FeedPost } from "@/lib/types";
import { MediaImage } from "./MediaImage";
import { Button } from "./ui";

function count(p: FeedPost) {
  const n = p.media.length;
  return n === 1 ? (p.media[0].kind === "video" ? "a video" : "a photo") : `${n} photos`;
}

/**
 * Posts waiting for review, above the feed. Parents see everyone's, as a "To review" row that opens each one;
 * a guest sees only their own, with a way to take one back.
 */
export function Pending({ posts, isParent, reviewers }: { posts: FeedPost[]; isParent: boolean; reviewers: string }) {
  if (!posts.length) return null;
  return isParent ? <ToReview posts={posts} /> : <Waiting posts={posts} reviewers={reviewers} />;
}

function ToReview({ posts }: { posts: FeedPost[] }) {
  const names = [...new Set(posts.map((p) => callName(p.author)))];
  return (
    <section aria-label="To review" className="mx-4 mb-8 rounded-[18px] border-2 border-line bg-paper-raised p-4">
      <h2 className="t-heading">To review</h2>
      <p className="t-body text-ink-muted">
        {posts.length === 1 ? `${names[0]} shared ${count(posts[0])}.` : `${posts.length} posts from ${names.slice(0, -1).join(", ")}${names.length > 1 ? " and " : ""}${names.at(-1)}.`} Nobody else sees {posts.length === 1 ? "it" : "them"} until you add {posts.length === 1 ? "it" : "them"}.
      </p>
      <ul className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1">
        {posts.map((p) => (
          <li key={p.id} className="shrink-0">
            <Link href={`/p/${p.id}`} className="block w-24" aria-label={`Review ${callName(p.author)}'s ${count(p)}`}>
              <span className="lp-photo block !p-1.5 !pb-1.5">
                <MediaImage m={p.media[0]} className="aspect-square w-full rounded-[2px]" />
              </span>
              <span className="t-meta mt-1.5 block truncate text-ink-muted normal-case">{callName(p.author)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Waiting({ posts, reviewers }: { posts: FeedPost[]; reviewers: string }) {
  return (
    <section aria-label="Waiting for review" className="mx-4 mb-8 rounded-[18px] border-2 border-line bg-paper-raised p-4">
      <h2 className="t-heading">Waiting for review</h2>
      <p className="t-body text-ink-muted">Only you can see {posts.length === 1 ? "this" : "these"} until {reviewers} add {posts.length === 1 ? "it" : "them"}.</p>
      <ul className="mt-3 divide-y-2 divide-line">
        <AnimatePresence initial={false}>
          {posts.map((p) => (
            <motion.li key={p.id} exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }} className="overflow-hidden">
              <WaitingRow post={p} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function WaitingRow({ post }: { post: FeedPost }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Link href={`/p/${post.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="size-14 shrink-0 overflow-hidden rounded-[4px] border-[3px] border-mat shadow-[var(--shadow-sticker)]">
          <MediaImage m={post.media[0]} className="size-full" />
        </span>
        <span className="min-w-0">
          <span className="t-body block truncate font-semibold">{post.caption || count(post)}</span>
          <span className="t-meta block text-ink-muted normal-case">Sent {new Date(post.taken_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
        </span>
      </Link>
      <Button
        size="sm"
        variant="ghost"
        busy={busy}
        onClick={() =>
          start(async () => {
            await deletePost(post.id);
            router.refresh();
          })
        }
      >
        Take back
      </Button>
    </div>
  );
}
