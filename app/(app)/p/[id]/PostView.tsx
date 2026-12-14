"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { addComment, deleteComment } from "@/app/actions/social";
import type { Comment, FeedPost } from "@/lib/types";
import { ageLabel } from "@/lib/age";
import { callName } from "@/lib/people";
import { timeAgo } from "@/lib/time";
import { PostCard } from "@/components/PostCard";
import { useSeenNow } from "@/components/Seen";
import { Avatar } from "@/components/Avatar";
import { Button, ErrorLine } from "@/components/ui";
import { Lightbox, PostMenu } from "@/components/lazy";
import { ReviewBar, WaitingBar } from "@/components/ReviewSheet";
import { Sheet } from "@/components/Sheet";
import { deletePost } from "@/app/actions/posts";
import { IconBack, IconMore } from "@/components/icons";

export function PostView({ post, comments: initial, birth, babyName, isParent, meId }: { post: FeedPost; comments: Comment[]; birth: string | null; babyName: string; isParent: boolean; meId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(null);
  const [synced, setSynced] = useState<number>();
  const [comments, setComments] = useState(initial);
  const [menu, setMenu] = useState(false);
  useSeenNow(post.id, !isParent && post.status === "published");
  const taken = new Date(post.taken_at);
  const waiting = post.status === "pending";
  // Guests can delete what they shared once it's in Nest (while it waits, the card below has "Take it back").
  const ownGuestPost = !isParent && post.author.id === meId && !waiting;

  return (
    <main className="mx-auto max-w-md">
      <header className="pt-safe sticky top-0 z-20 border-b-2 border-edge bg-paper">
        <div className="flex h-16 items-center justify-between px-2">
          <button onClick={() => (history.length > 1 ? router.back() : router.push("/"))} className="flex size-12 items-center justify-center rounded-[14px]" aria-label="Back">
            <IconBack className="size-6" />
          </button>
          <div className="text-center leading-tight">
            <p className="t-label">{taken.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
            {birth && <p className="t-meta text-ink-muted">{babyName} was {ageLabel(birth, taken).toLowerCase()}</p>}
          </div>
          {(isParent && !waiting) || ownGuestPost ? (
            <button onClick={() => setMenu(true)} className="flex size-12 items-center justify-center rounded-[14px]" aria-label="Post options">
              <IconMore className="size-6" />
            </button>
          ) : (
            <span className="size-12" />
          )}
        </div>
      </header>

      <div className="px-4 pt-8">
        <PostCard post={post} tilt="left" priority onOpen={setOpen} syncIndex={synced} showComments={false} waitingReview={waiting} />
      </div>

      {waiting ? (
        isParent ? (
          <ReviewBar post={post} birth={birth} babyName={babyName} />
        ) : (
          <WaitingBar postId={post.id} />
        )
      ) : (
        <Comments postId={post.id} comments={comments} setComments={setComments} isParent={isParent} />
      )}

      <AnimatePresence>
        {open !== null && (
          <Lightbox
            post={post}
            index={open}
            onClose={(i) => {
              setSynced(i);
              setOpen(null);
            }}
          />
        )}
      </AnimatePresence>
      {isParent && !waiting && <PostMenu post={post} open={menu} onClose={() => setMenu(false)} birth={birth} babyName={babyName} />}
      {ownGuestPost && <OwnPostSheet postId={post.id} open={menu} onClose={() => setMenu(false)} />}
    </main>
  );
}

function Comments({ postId, comments, setComments, isParent }: { postId: string; comments: Comment[]; setComments: (c: Comment[]) => void; isParent: boolean }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const send = () =>
    start(async () => {
      setError(null);
      const r = await addComment(postId, body);
      if (r.ok) {
        setComments(r.comments);
        setBody("");
      } else setError(r.error);
    });

  return (
    <section id="comments" className="px-4 pb-6">
      <h2 className="t-heading mb-4">{comments.length ? (comments.length === 1 ? "1 comment" : `${comments.length} comments`) : "No comments yet"}</h2>
      <ul className="space-y-4">
        <AnimatePresence initial={false}>
          {comments.map((c) => (
            <motion.li
              key={c.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }}
              className="flex gap-3"
            >
              <Avatar name={c.author.display_name} src={c.author.avatar} size={36} />
              <div className="min-w-0 flex-1">
                <p className="t-body flex items-baseline gap-2">
                  <span className="font-semibold">{callName(c.author)}</span>
                  {c.author.relationship && <span className="text-ink-muted">{c.author.relationship}</span>}
                  <span className="t-meta ml-auto text-ink-muted">{timeAgo(c.created_at)}</span>
                </p>
                <p className="selectable t-body-lg whitespace-pre-line">{c.body}</p>
                {(c.mine || isParent) && (
                  <button
                    className="t-label mt-0.5 py-1 text-danger"
                    onClick={() => {
                      setComments(comments.filter((x) => x.id !== c.id));
                      deleteComment(c.id, postId);
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <form className="sticky bottom-[calc(env(safe-area-inset-bottom)+66px)] -mx-4 mt-6 flex items-end gap-2 border-t-2 border-line bg-paper px-4 py-3" onSubmit={(e) => (e.preventDefault(), send())}>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={1}
          maxLength={1000}
          placeholder="Add a comment"
          className="t-body-lg max-h-32 min-h-12 flex-1 resize-none rounded-[8px] border-2 border-edge bg-paper-raised px-4 py-[9px] text-ink outline-none placeholder:text-ink-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
          onInput={(e) => {
            const t = e.currentTarget;
            t.style.height = "auto";
            t.style.height = `${t.scrollHeight}px`;
          }}
        />
        <Button type="submit" busy={busy} disabled={!body.trim()}>
          Post
        </Button>
      </form>
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}

/** A guest's own post, once it's in Nest: they can delete it. */
function OwnPostSheet({ postId, open, onClose }: { postId: string; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet open={open} onClose={onClose} title="Your post">
      <p className="t-body mb-4">Deleting removes the post, its photos and its comments for everyone. It can&apos;t be undone.</p>
      <ErrorLine>{error}</ErrorLine>
      <Button
        variant="danger"
        block
        busy={busy}
        onClick={() =>
          start(async () => {
            const r = await deletePost(postId);
            if (!r.ok) return setError(r.error);
            onClose();
            router.replace("/");
          })
        }
      >
        Delete post
      </Button>
    </Sheet>
  );
}
