"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { deletePost, removeMedia, updatePost } from "@/app/actions/posts";
import type { FeedPost } from "@/lib/types";
import { AUDIENCE } from "@/lib/types";
import { ageLabel } from "@/lib/age";
import { Sheet } from "./Sheet";
import { Segmented } from "./Segmented";
import { Button, ErrorLine, Label } from "./ui";
import { NoteField } from "./lp";
import { MilestonePicker } from "./MilestonePicker";
import { MediaImage } from "./MediaImage";
import { IconClose } from "./icons";

function localInput(d: Date) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/** The parents' edit sheet for a post: words, milestone, date, photos, audience, or delete it. */
export function PostMenu({ post, open, onClose, onDeleted, birth, babyName }: { post: FeedPost | null; open: boolean; onClose: () => void; onDeleted?: () => void; birth: string | null; babyName: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="Edit post">
      {post && <Form key={post.id} post={post} onClose={onClose} onDeleted={onDeleted} birth={birth} babyName={babyName} />}
    </Sheet>
  );
}

function Form({ post, onClose, onDeleted, birth, babyName }: { post: FeedPost; onClose: () => void; onDeleted?: () => void; birth: string | null; babyName: string }) {
  const router = useRouter();
  const [caption, setCaption] = useState(post.caption ?? "");
  const [audience, setAudience] = useState(post.audience);
  const [milestone, setMilestone] = useState(post.milestone ?? "");
  const [when, setWhen] = useState(localInput(new Date(post.taken_at)));
  const [media, setMedia] = useState(post.media);
  const [dropping, setDropping] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const taken = when ? new Date(when) : new Date(post.taken_at);

  const drop = (id: string) =>
    start(async () => {
      setError(null);
      const r = await removeMedia(post.id, id);
      setDropping(null);
      if (!r.ok) return setError(r.error);
      setMedia((m) => m.filter((x) => x.id !== id));
      router.refresh();
    });

  return (
    <div className="space-y-5">
      {media.length > 1 && (
        <div>
          <Label>Photos</Label>
          <ul className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pt-2 pb-1">
            <AnimatePresence initial={false}>
              {media.map((m) => (
                <motion.li key={m.id} layout exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }} className="relative shrink-0">
                  <div className="size-20 overflow-hidden rounded-[8px] border-2 border-edge">
                    <MediaImage m={m} className="size-full" />
                  </div>
                  {dropping === m.id ? (
                    <button
                      onClick={() => drop(m.id)}
                      disabled={busy}
                      className="t-meta absolute inset-0 flex items-center justify-center rounded-[8px] bg-paper/90 font-semibold text-danger"
                    >
                      {busy ? "…" : "Remove"}
                    </button>
                  ) : (
                    <button
                      onClick={() => setDropping(m.id)}
                      aria-label="Remove this photo"
                      className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full border-2 border-edge bg-paper-raised after:absolute after:-inset-2"
                    >
                      <IconClose className="size-4" />
                    </button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <p className="t-body mt-2 text-ink-muted">Tap × then Remove. This takes it off for everyone.</p>
        </div>
      )}

      <NoteField label="What happened?" value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} maxLength={2000} />
      <MilestonePicker value={milestone} onChange={setMilestone} />

      <label className="block">
        <Label>When</Label>
        <div className="flex items-center justify-between gap-3 rounded-[8px] border-2 border-edge bg-paper-raised px-4 py-3">
          <span>
            <span className="t-heading block">{taken.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
            {birth && <span className="t-body block text-ink-muted">{babyName} was {ageLabel(birth, taken).toLowerCase()}</span>}
          </span>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="t-body min-w-0 bg-transparent text-ink-muted" />
        </div>
      </label>

      <div>
        <Label>Who can see this</Label>
        <Segmented label="Who can see this" value={audience} onChange={setAudience} options={AUDIENCE.map((a) => ({ value: a.value, label: a.label }))} />
      </div>
      <ErrorLine>{error}</ErrorLine>
      <Button
        variant="primary"
        block
        busy={busy}
        onClick={() =>
          start(async () => {
            const r = await updatePost(post.id, { caption, milestone, audience, ...(when ? { taken_at: new Date(when).toISOString() } : {}) });
            if (!r.ok) return setError(r.error);
            onClose();
            router.refresh();
          })
        }
      >
        Save changes
      </Button>
      {confirm ? (
        <div className="rounded-[14px] border-2 border-line bg-paper p-4">
          <p className="t-body mb-4">This removes the post, its photos and its comments for everyone. It can&apos;t be undone.</p>
          <div className="flex gap-2">
            <Button className="flex-1 justify-center" onClick={() => setConfirm(false)}>
              Keep
            </Button>
            <Button
              variant="danger"
              className="flex-1 justify-center"
              busy={busy}
              onClick={() =>
                start(async () => {
                  const r = await deletePost(post.id);
                  if (!r.ok) return setError(r.error);
                  onClose();
                  if (onDeleted) onDeleted();
                  else router.replace("/");
                })
              }
            >
              Delete
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" block className="!text-danger" onClick={() => setConfirm(true)}>
          Delete post
        </Button>
      )}
    </div>
  );
}
