"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approvePost, declinePost, deletePost } from "@/app/actions/posts";
import { callName } from "@/lib/people";
import { ageLabel } from "@/lib/age";
import { AUDIENCE, type FeedPost } from "@/lib/types";
import { Sheet } from "./Sheet";
import { Segmented } from "./Segmented";
import { Button, ErrorLine, Label } from "./ui";
import { NoteField } from "./lp";
import { MilestonePicker } from "./MilestonePicker";
import { APP_NAME } from "@/lib/brand";

function localInput(d: Date) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/** Under a waiting post, for parents: add it as it is, change it first, or don't add it. */
export function ReviewBar({ post, birth, babyName }: { post: FeedPost; birth: string | null; babyName: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const who = callName(post.author);

  const add = () =>
    start(async () => {
      setError(null);
      const r = await approvePost(post.id, { audience: 1 });
      if (!r.ok) return setError(r.error);
      router.replace(`/?posted=${post.id}`);
    });
  const decline = () =>
    start(async () => {
      const r = await declinePost(post.id);
      if (!r.ok) return setError(r.error);
      router.replace("/");
    });

  return (
    <section aria-label="Review" className="mx-4 mt-2 rounded-[18px] border-2 border-line bg-paper-raised p-4">
      <h2 className="t-heading">{who} shared this</h2>
      <p className="t-body text-ink-muted">Nobody else can see it yet. Add it and everyone in {APP_NAME} will, and {who} gets a note.</p>
      <div className="mt-4 space-y-2">
        <Button variant="primary" block busy={busy && !declining} onClick={add}>
          Add to {APP_NAME}
        </Button>
        <Button block onClick={() => setEditing(true)} disabled={busy}>
          Change it first
        </Button>
        {declining ? (
          <div className="rounded-[14px] border-2 border-line bg-paper p-4">
            <p className="t-body mb-4">The photos are deleted. {who} sees a short note that they weren&apos;t added, with no reason.</p>
            <div className="flex gap-2">
              <Button className="flex-1 justify-center" onClick={() => setDeclining(false)}>
                Keep
              </Button>
              <Button variant="danger" className="flex-1 justify-center" busy={busy} onClick={decline}>
                Don&apos;t add
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" block className="!text-danger" onClick={() => setDeclining(true)} disabled={busy}>
            Don&apos;t add
          </Button>
        )}
      </div>
      <ErrorLine>{error}</ErrorLine>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Change, then add">
        {editing && <EditAndAdd post={post} birth={birth} babyName={babyName} />}
      </Sheet>
    </section>
  );
}

function EditAndAdd({ post, birth, babyName }: { post: FeedPost; birth: string | null; babyName: string }) {
  const router = useRouter();
  const [caption, setCaption] = useState(post.caption ?? "");
  const [milestone, setMilestone] = useState("");
  const [audience, setAudience] = useState(1);
  const [when, setWhen] = useState(localInput(new Date(post.taken_at)));
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const taken = when ? new Date(when) : new Date(post.taken_at);

  return (
    <div className="space-y-5">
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
        <p className="t-body mt-3 text-ink-muted">{AUDIENCE.find((a) => a.value === audience)?.hint}</p>
      </div>
      <ErrorLine>{error}</ErrorLine>
      <Button
        variant="primary"
        block
        busy={busy}
        onClick={() =>
          start(async () => {
            const r = await approvePost(post.id, { caption, milestone, audience, ...(when ? { taken_at: new Date(when).toISOString() } : {}) });
            if (!r.ok) return setError(r.error);
            router.replace(`/?posted=${post.id}`);
          })
        }
      >
        Add to {APP_NAME}
      </Button>
    </div>
  );
}

/** Under a guest's own waiting post: what's happening, and a way to take it back. */
export function WaitingBar({ postId }: { postId: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <section aria-label="Waiting for review" className="mx-4 mt-2 rounded-[18px] border-2 border-line bg-paper-raised p-4">
      <h2 className="t-heading">Waiting for review</h2>
      <p className="t-body text-ink-muted">Only you can see this until it&apos;s added. You&apos;ll get a note when it is.</p>
      <Button
        variant="ghost"
        block
        className="mt-3"
        busy={busy}
        onClick={() =>
          start(async () => {
            await deletePost(postId);
            router.replace("/");
          })
        }
      >
        Take it back
      </Button>
    </section>
  );
}
