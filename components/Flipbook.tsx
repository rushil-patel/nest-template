"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clearPortrait, setPortrait } from "@/app/actions/portraits";
import { ordinal } from "@/lib/letters";
import {
  daysBetween,
  monthDay,
  monthLabel,
  type Portrait,
} from "@/lib/portraits";
import type { GalleryItem } from "@/lib/types";
import { EmptyState, PhotoCard } from "./lp";
import { MomentsHeader } from "./MomentsHeader";
import { Sheet } from "./Sheet";
import { Button, ErrorLine } from "./ui";
import { APP_NAME } from "@/lib/brand";

const shortDate = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

type Props = {
  portraits: Portrait[];
  name: string;
  birth: string | null;
  current: number;
  isParent: boolean;
  photos: GalleryItem[];
  tz: string;
};

export function Flipbook({
  portraits,
  name,
  birth,
  current,
  isParent,
  photos,
  tz,
}: Props) {
  const [index, setIndex] = useState(Math.max(0, portraits.length - 1));
  const [playing, setPlaying] = useState(false);
  const [choosing, setChoosing] = useState<number | null>(null);
  const drag = useRef<{ x: number; from: number } | null>(null);
  const at = Math.min(index, portraits.length - 1);
  const shown = portraits[at];

  // Play: one month every quarter second from the start, then stop on the latest.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setIndex((i) => {
        if (i >= portraits.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 260);
    return () => clearInterval(t);
  }, [playing, portraits.length]);

  const play = () => {
    if (playing) return setPlaying(false);
    setIndex(0);
    setPlaying(true);
  };

  // Dragging across the photo flips through the months, like thumbing a flipbook's pages.
  const onDown = (e: React.PointerEvent) => {
    setPlaying(false);
    drag.current = { x: e.clientX, from: at };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const step = Math.max(14, 260 / Math.max(1, portraits.length));
    setIndex(
      Math.max(
        0,
        Math.min(
          portraits.length - 1,
          drag.current.from + Math.round((e.clientX - drag.current.x) / step),
        ),
      ),
    );
  };
  const onUp = () => (drag.current = null);

  const day = birth ? Number(birth.slice(8, 10)) : null;
  const has = new Set(portraits.map((p) => p.month));
  const thisMonthMissing =
    isParent && birth && current >= 0 && !has.has(current);

  return (
    <main className="mx-auto max-w-md overflow-x-clip pb-28">
      <MomentsHeader babyName={name} birth={birth} view="flipbook" />

      {!birth ? (
        <EmptyState
          art="photo"
          title="Add a birthday first"
          body={`The flipbook lines up a photo for each month of ${name}'s age. Add the birthday in You, then come back.`}
        />
      ) : portraits.length === 0 ? (
        <EmptyState
          art="photo"
          title="One photo a month"
          body={`Take a photo of ${name} on the ${ordinal(day!)} of every month, in the same spot. ${APP_NAME} lines them up here so you can flip through and watch ${name} grow.`}
          action={
            isParent && current >= 0 ? (
              <Button variant="primary" onClick={() => setChoosing(current)}>
                Pick this month&apos;s photo
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="px-6">
          <div
            className="touch-pan-y select-none"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <PhotoCard
              tilt="none"
              tape="sunny"
              caption={monthLabel(shown.month)}
              date={shortDate(monthDay(birth, shown.month))}
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-[2px] bg-kraft">
                {/* Every page stays mounted and decoded, so flipping never waits on an image. */}
                {portraits.map((p, i) => (
                  <img
                    key={p.month}
                    src={p.thumb}
                    alt={
                      i === at
                        ? `${name} at ${monthLabel(p.month).toLowerCase()}`
                        : ""
                    }
                    aria-hidden={i !== at}
                    draggable={false}
                    decoding="async"
                    className="absolute inset-0 size-full object-cover"
                    style={{ opacity: i === at ? 1 : 0 }}
                  />
                ))}
              </div>
            </PhotoCard>
          </div>

          {portraits.length > 1 && (
            <div className="mt-6 flex items-center gap-4">
              <Button
                size="sm"
                variant={playing ? "secondary" : "primary"}
                onClick={play}
                disabled={portraits.length < 2}
                aria-label={playing ? "Stop" : "Play the flipbook"}
              >
                {playing ? "Stop" : "Play"}
              </Button>
              <input
                type="range"
                min={0}
                max={Math.max(0, portraits.length - 1)}
                step={1}
                value={at}
                onChange={(e) => {
                  setPlaying(false);
                  setIndex(Number(e.target.value));
                }}
                aria-label="Month"
                aria-valuetext={monthLabel(shown.month)}
                disabled={portraits.length < 2}
                className="h-11 min-w-0 flex-1 accent-[var(--coral)]"
              />
            </div>
          )}
          <p className="t-body mt-3 text-ink-muted">
            {portraits.length === 1
              ? "The first page. Each month's photo adds another."
              : `${portraits.length} months. Drag across the photo to flip through.`}
          </p>
        </section>
      )}

      {isParent && birth && current >= 0 && portraits.length > 0 && (
        <section className="mt-12 px-4">
          <h2 className="t-heading">Every month</h2>
          <p className="t-body mt-1 mb-4 text-ink-muted">
            {thisMonthMissing
              ? "This month's photo is still to pick."
              : "Tap a month to pick or change its photo."}
          </p>
          <ul className="grid grid-cols-4 gap-2">
            {Array.from({ length: current + 1 }, (_, m) => current - m).map(
              (m) => {
                const p = portraits.find((x) => x.month === m);
                return (
                  <li key={m}>
                    <button
                      onClick={() => setChoosing(m)}
                      className="block w-full text-left"
                      aria-label={`${monthLabel(m)}: ${p ? "change the photo" : "pick a photo"}`}
                    >
                      <span
                        className={`flex aspect-[4/5] items-center justify-center overflow-hidden rounded-[6px] ${p ? "bg-kraft" : "border-2 border-dashed border-line text-ink-muted"}`}
                      >
                        {p ? (
                          <img
                            src={p.thumb}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          <span className="t-heading">+</span>
                        )}
                      </span>
                      <span className="t-label mt-1 block truncate">
                        {monthLabel(m)}
                      </span>
                    </button>
                  </li>
                );
              },
            )}
          </ul>
        </section>
      )}

      {isParent && birth && (
        <PortraitPicker
          month={choosing}
          onClose={() => setChoosing(null)}
          birth={birth}
          photos={photos}
          chosen={portraits.find((p) => p.month === choosing)?.mediaId ?? null}
          name={name}
          tz={tz}
        />
      )}
    </main>
  );
}

/** Photos from around one monthly day, closest first, to pick that month's portrait from. */
function PortraitPicker({
  month,
  onClose,
  birth,
  photos,
  chosen,
  name,
  tz,
}: {
  month: number | null;
  onClose: () => void;
  birth: string;
  photos: GalleryItem[];
  chosen: string | null;
  name: string;
  tz: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const target = month === null ? null : monthDay(birth, month);
  const near = useMemo(() => {
    if (target === null || month === null) return [];
    const next = monthDay(birth, month + 1);
    const local = (iso: string) =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(iso));
    // From a week before the day up to the next monthly day: whatever was taken for this month.
    return photos
      .filter((p) => p.kind === "photo")
      .map((p) => ({ p, d: local(p.taken_at) }))
      .filter(({ d }) => daysBetween(target, d) >= -7 && d < next)
      .sort(
        (a, b) =>
          Math.abs(daysBetween(target, a.d)) -
          Math.abs(daysBetween(target, b.d)),
      )
      .map(({ p }) => p);
  }, [photos, birth, month, target, tz]);

  const pick = (mediaId: string) =>
    start(async () => {
      setError(null);
      const r = await setPortrait(month!, mediaId);
      if (!r.ok) return setError(r.error);
      router.refresh();
      onClose();
    });

  const clear = () =>
    start(async () => {
      setError(null);
      const r = await clearPortrait(month!);
      if (!r.ok) return setError(r.error);
      router.refresh();
      onClose();
    });

  return (
    <Sheet
      open={month !== null}
      onClose={onClose}
      title={month === null ? "" : `${monthLabel(month)} photo`}
      tape="sky"
    >
      {target && (
        <div className="space-y-4">
          <p className="t-body text-ink-muted">
            {near.length
              ? `Photos from around ${shortDate(target)}. Pick the one that fits the rest.`
              : `No photos from around ${shortDate(target)} yet. Share one of ${name}, then pick it here.`}
          </p>
          {near.length > 0 && (
            <ul className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto">
              {near.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => pick(p.id)}
                    disabled={busy}
                    aria-pressed={p.id === chosen}
                    aria-label={`Photo from ${shortDate(new Date(p.taken_at).toISOString().slice(0, 10))}`}
                    className={`block aspect-[4/5] w-full overflow-hidden rounded-[6px] bg-kraft ${p.id === chosen ? "outline-3 outline-offset-2 outline-coral" : ""}`}
                  >
                    <img
                      src={p.tile}
                      alt=""
                      className="size-full object-cover"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ErrorLine>{error}</ErrorLine>
          {chosen && (
            <Button variant="danger" block busy={busy} onClick={clear}>
              Take this month out
            </Button>
          )}
        </div>
      )}
    </Sheet>
  );
}
