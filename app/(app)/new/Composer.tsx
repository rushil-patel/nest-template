"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, Reorder } from "motion/react";
import { prepareUpload, publishPost } from "@/app/actions/posts";
import { processFile, upload, type Processed } from "@/lib/image";
import { ageLabel } from "@/lib/age";
import { AUDIENCE } from "@/lib/types";
import { Segmented } from "@/components/Segmented";
import { Button, ErrorLine, Label, Spinner } from "@/components/ui";
import { NoteField, PhotoCard } from "@/components/lp";
import { MilestonePicker } from "@/components/MilestonePicker";
import { IconClose, IconPlay, IconPlus } from "@/components/icons";
import { APP_NAME } from "@/lib/brand";

type Item = { id: string; name: string; state: "working" | "ready" | "error"; data?: Processed; error?: string };

function localInput(d: Date) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/** `guest`: someone a parent allowed to share. No milestone or audience; the post waits for the parents' review. */
export function Composer({ babyName, birth, guest = false, reviewers = "" }: { babyName: string; birth: string | null; guest?: boolean; reviewers?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [caption, setCaption] = useState("");
  const [milestone, setMilestone] = useState("");
  const [audience, setAudience] = useState(1);
  const [when, setWhen] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => items.forEach((i) => i.data && URL.revokeObjectURL(i.data.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = items.filter((i) => i.state === "ready");
  const working = items.some((i) => i.state === "working");
  const earliest = useMemo(() => {
    const dates = ready.map((i) => i.data!.takenAt?.getTime()).filter(Boolean) as number[];
    return dates.length ? new Date(Math.min(...dates)) : new Date();
  }, [ready]);
  const takenAt = when ? new Date(when) : earliest;

  const add = (files: FileList | null) => {
    if (!files) return;
    const next = [...files].slice(0, 20 - items.length).map((f) => ({ id: crypto.randomUUID(), name: f.name, state: "working" as const, file: f }));
    setItems((prev) => [...prev, ...next.map(({ id, name, state }) => ({ id, name, state }))]);
    next.forEach(async ({ id, file }) => {
      try {
        const data = await processFile(file);
        setItems((prev) => prev.map((i) => (i.id === id ? { ...i, state: "ready", data } : i)));
      } catch (e) {
        setItems((prev) => prev.map((i) => (i.id === id ? { ...i, state: "error", error: (e as Error).message } : i)));
      }
    });
  };

  const publish = async () => {
    setError(null);
    if (!ready.length) return setError("Add at least one photo or video.");
    setProgress(0);
    try {
      const blobs = ready.flatMap((i) => [i.data!.full, i.data!.thumb]);
      const prep = await prepareUpload(blobs.map((b) => ({ type: b.type, size: b.size })));
      if (!prep.ok) throw new Error(prep.error);
      const total = blobs.reduce((a, b) => a + b.size, 0);
      const done = new Array(blobs.length).fill(0);
      // Three at a time keeps phones on cellular responsive.
      let next = 0;
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          while (next < blobs.length) {
            const i = next++;
            await upload(prep.slots[i].url, blobs[i], (f) => {
              done[i] = f * blobs[i].size;
              setProgress(done.reduce((a, b) => a + b, 0) / total);
            });
          }
        }),
      );
      const res = await publishPost({
        postId: prep.postId,
        caption,
        milestone,
        audience,
        taken_at: takenAt.toISOString(),
        media: ready.map((it, i) => ({
          kind: it.data!.kind,
          key_full: prep.slots[i * 2].key,
          key_thumb: prep.slots[i * 2 + 1].key,
          width: it.data!.width,
          height: it.data!.height,
          duration_s: it.data!.duration_s,
          thumbhash: it.data!.thumbhash,
        })),
      });
      if (!res.ok) throw new Error(res.error);
      setProgress(1);
      router.replace(res.pending ? "/?sent=1" : `/?posted=${res.id}`);
      router.refresh();
    } catch (e) {
      setProgress(null);
      setError((e as Error).message || "Something went wrong. Try again.");
    }
  };

  const busy = progress !== null;

  return (
    <main className="pt-safe mx-auto min-h-dvh max-w-md">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b-2 border-edge bg-paper px-2">
        <Button variant="ghost" onClick={() => router.back()} disabled={busy}>
          Cancel
        </Button>
        <span className="t-heading">New moment</span>
        <Button variant="primary" size="sm" onClick={publish} disabled={busy || working || !ready.length} className="mr-2 min-w-[84px] justify-center overflow-hidden">
          {busy && <motion.span className="absolute inset-y-0 left-0 bg-on-color/15" animate={{ width: `${(progress ?? 0) * 100}%` }} />}
          <span className="relative">{busy ? `${Math.round((progress ?? 0) * 100)}%` : guest ? "Send" : "Share"}</span>
        </Button>
      </header>

      <section className="px-4 pt-6">
        {items.length === 0 ? (
          <button onClick={() => input.current?.click()} className="lp-kraft flex w-full flex-col items-center gap-2 rounded-[22px] px-6 pt-10 pb-8 transition-transform duration-[140ms] active:scale-[0.98]">
            <PhotoCard tilt="left" tape="sunny" width={170} alt="An empty print" />
            <span className="t-heading mt-6 text-ink">Add photos and videos</span>
            <span className="t-body text-ink">Up to 20, videos up to a minute</span>
          </button>
        ) : (
          <Reorder.Group axis="x" values={items} onReorder={setItems} className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pt-3 pb-4">
            <AnimatePresence initial={false}>
              {items.map((it, i) => (
                <Reorder.Item
                  key={it.id}
                  value={it}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }}
                  whileDrag={{ scale: 1.04, zIndex: 30 }}
                  className="group relative shrink-0"
                  style={{ width: it.data ? Math.min(220, Math.max(120, (200 * it.data.width) / it.data.height)) + 24 : 160 }}
                >
                  <div className="lp-photo lp-anim-drop !pb-3 group-active:shadow-[0_1px_0_rgba(45,42,50,.06),0_18px_30px_-10px_rgba(45,42,50,.4)]" style={{ ["--lp-tilt" as string]: i % 2 ? "var(--tilt-right)" : "var(--tilt-left)" }}>
                  <div className="relative h-[200px] overflow-hidden rounded-[2px] bg-sky-soft">
                    {it.state === "working" && (
                      <div className="flex size-full items-center justify-center text-ink">
                        <Spinner />
                      </div>
                    )}
                    {it.state === "error" && <p className="t-body p-3 text-danger">{it.error}</p>}
                    {it.data && <img src={it.data.preview} alt="" className="pointer-events-none size-full object-cover" />}
                    {it.data?.kind === "video" && (
                      <span className="t-meta absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-mat px-2 py-0.5 text-on-mat">
                        <IconPlay className="size-3" />
                        {Math.round(it.data.duration_s ?? 0)}s
                      </span>
                    )}
                  </div>
                  </div>
                  {!busy && (
                    <button
                      aria-label="Remove"
                      onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}
                      className="absolute -top-3 -right-3 z-10 flex size-9 items-center justify-center rounded-full border-2 border-edge bg-paper-raised text-ink"
                    >
                      <IconClose className="size-4" />
                    </button>
                  )}
                </Reorder.Item>
              ))}
            </AnimatePresence>
            {items.length < 20 && !busy && (
              <button onClick={() => input.current?.click()} className="lp-kraft flex h-[224px] w-24 shrink-0 items-center justify-center rounded-[4px] text-ink" aria-label="Add more">
                <IconPlus className="size-7" />
              </button>
            )}
          </Reorder.Group>
        )}
        <input ref={input} type="file" accept="image/*,video/mp4,video/quicktime" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
        {items.length > 1 && !busy && <p className="t-body mt-1 text-ink-muted">Drag to change the order.</p>}
        {items.some((i) => i.data?.kind === "video") && (
          <p className="t-body mt-2 text-ink-muted">Tip: on iPhone, Settings › Camera › Formats › Most Compatible makes videos play on every phone.</p>
        )}
      </section>

      <section className="space-y-8 px-4 pt-8 pb-16">
        <NoteField
          label="What happened?"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={`What's ${babyName} up to?`}
          rows={3}
          maxLength={2000}
          hint="A few words show up handwritten on the print. Longer notes sit beneath it."
        />

        {!guest && <MilestonePicker value={milestone} onChange={setMilestone} />}

        <label className="block">
          <Label>When</Label>
          <div className="flex items-center justify-between gap-3 rounded-[8px] border-2 border-edge bg-paper-raised px-4 py-3">
            <span>
              <span className="t-heading block">{takenAt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
              {birth && <span className="t-body block text-ink-muted">{babyName} was {ageLabel(birth, takenAt).toLowerCase()}</span>}
            </span>
            <input type="datetime-local" value={localInput(takenAt)} onChange={(e) => setWhen(e.target.value || null)} className="t-body min-w-0 bg-transparent text-ink-muted" />
          </div>
        </label>

        {guest ? (
          <p className="t-body rounded-[14px] border-2 border-line bg-paper-raised p-4 text-ink-muted">
            {reviewers} will look at {items.length > 1 ? "these" : "this"} first. Once they add {items.length > 1 ? "them" : "it"}, everyone in {APP_NAME} can see {items.length > 1 ? "them" : "it"}.
          </p>
        ) : (
          <div>
            <Label>Who can see this</Label>
            <Segmented label="Who can see this" value={audience} onChange={setAudience} options={AUDIENCE.map((a) => ({ value: a.value, label: a.label }))} />
            <p className="t-body mt-3 text-ink-muted">{AUDIENCE.find((a) => a.value === audience)?.hint}</p>
          </div>
        )}

        <ErrorLine>{error}</ErrorLine>
      </section>
    </main>
  );
}
