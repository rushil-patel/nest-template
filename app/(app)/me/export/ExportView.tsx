"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { downloadZip } from "client-zip";
import { exportMonths } from "@/app/actions/export";
import { IconBack } from "@/components/icons";
import { Button, ErrorLine } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { APP_NAME } from "@/lib/brand";

type Month = { key: string; label: string; photos: number; videos: number };
export type Backup = { ran_at: string | null; ok: boolean; photos: number; remaining: number; note: string | null } | null;
type Progress = { done: number; total: number; label: string };

declare global {
  interface Window {
    showSaveFilePicker?: (o: { suggestedName: string; types?: { description: string; accept: Record<string, string[]> }[] }) => Promise<{ createWritable: () => Promise<WritableStream> }>;
  }
}

const count = (m: { photos: number; videos: number }) =>
  [m.photos && `${m.photos} photo${m.photos === 1 ? "" : "s"}`, m.videos && `${m.videos} video${m.videos === 1 ? "" : "s"}`].filter(Boolean).join(" and ") || "Nothing yet";

/**
 * Download everything in Nest as zips, built right here in the browser from the full-size files (nothing
 * extra is stored on a server). On a computer with Chrome or Edge the zip streams straight to disk.
 */
export function ExportView({ babyName, months, backup }: { babyName: string; months: Month[]; backup: Backup }) {
  const router = useRouter();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<string | null>(null);
  const stop = useRef(false);
  const total = months.reduce((a, m) => ({ photos: a.photos + m.photos, videos: a.videos + m.videos }), { photos: 0, videos: 0 });
  const slug = babyName.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || APP_NAME.replace(/[^\p{L}\p{N}]+/gu, "-");

  async function save(keys: string[], zipName: string, label: string) {
    setError(null);
    setFinished(null);
    stop.current = false;
    // Ask where to save first (it has to follow the tap directly), where the browser can stream to disk.
    let sink: WritableStream | null = null;
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: zipName, types: [{ description: "Zip archive", accept: { "application/zip": [".zip"] } }] });
        sink = await handle.createWritable();
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      setProgress({ done: 0, total: 0, label });
      const parts = await exportMonths(keys);
      const files = parts.flatMap((m) => m.files);
      const totalFiles = files.length;
      setProgress({ done: 0, total: totalFiles, label });
      const notes = parts.map((m) => ({ name: `${m.key}/moments.json`, lastModified: new Date(), input: JSON.stringify(m.moments, null, 2) }));

      async function* entries() {
        yield* notes;
        let done = 0;
        for (const f of files) {
          if (stop.current) throw new DOMException("Stopped", "AbortError");
          const res = await fetch(f.url, { cache: "no-store" });
          if (!res.ok) throw new Error(`A file couldn't be downloaded (${res.status}).`);
          yield { name: f.name, lastModified: new Date(f.at), input: res };
          setProgress({ done: ++done, total: totalFiles, label });
        }
      }

      const zip = downloadZip(entries());
      if (sink) {
        await zip.body!.pipeTo(sink);
      } else {
        const blob = await zip.blob();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = zipName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      }
      setFinished(`${label}: ${totalFiles} file${totalFiles === 1 ? "" : "s"} saved.`);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setError("Download stopped. Nothing was saved.");
      else setError(e instanceof Error && e.message.startsWith("A file") ? `${e.message} Try again in a minute.` : "The download didn't finish. Check your connection and try again.");
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;

  return (
    <main className="mx-auto max-w-md pb-28">
      <header className="pt-safe sticky top-0 z-20 border-b-2 border-edge bg-paper">
        <div className="flex h-16 items-center gap-1 px-2">
          <button onClick={() => (history.length > 1 ? router.back() : router.push("/me"))} className="flex size-12 items-center justify-center rounded-[14px]" aria-label="Back">
            <IconBack className="size-6" />
          </button>
          <h1 className="t-heading">Download everything</h1>
        </div>
      </header>

      <section className="px-4 pt-6">
        <p className="t-body-lg">Every photo and video in {APP_NAME} at full size, with captions, milestones and comments in a file alongside. Files are named by date, so they sort in order in any photo app.</p>
        <p className="t-body mt-3 text-ink-muted">Easiest on a computer. A whole year can be a few gigabytes; on a phone, save one month at a time.</p>

        <div className="mt-6">
          <Button variant="primary" block busy={busy && progress?.label === "Everything"} disabled={busy || !months.length} onClick={() => save(months.map((m) => m.key), `${slug} - ${APP_NAME}.zip`, "Everything")}>
            Download everything
          </Button>
          <p className="t-body mt-2 text-center text-ink-muted">{count(total)}</p>
        </div>

        {progress && (
          <div className="mt-6 rounded-[14px] border-2 border-line bg-paper-raised p-4" role="status" aria-live="polite">
            <p className="t-body font-semibold">
              {progress.label}: {progress.total ? `${progress.done} of ${progress.total}` : "getting ready"}
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-kraft">
              <div className="h-full rounded-full bg-coral transition-[width] duration-300" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 4}%` }} />
            </div>
            <p className="t-body mt-3 text-ink-muted">Keep this screen open until it finishes.</p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => (stop.current = true)}>
              Stop
            </Button>
          </div>
        )}
        {finished && <p className="t-body mt-4 rounded-[14px] bg-sprout-soft p-4">{finished}</p>}
        <ErrorLine>{error}</ErrorLine>
      </section>

      <section className="mt-10 px-4">
        <h2 className="t-heading mb-1">By month</h2>
        <ul className="divide-y-2 divide-line">
          {months.map((m) => (
            <li key={m.key} className="flex items-center justify-between gap-3 py-3">
              <span>
                <span className="t-body block font-semibold">{m.label}</span>
                <span className="t-body block text-ink-muted">{count(m)}</span>
              </span>
              <Button size="sm" busy={busy && progress?.label === m.label} disabled={busy} onClick={() => save([m.key], `${slug} - ${m.label}.zip`, m.label)}>
                Download
              </Button>
            </li>
          ))}
        </ul>
        {!months.length && <p className="t-body text-ink-muted">Nothing to download yet.</p>}
      </section>

      <section className="mt-10 px-4">
        <h2 className="t-heading mb-1">Nightly backup</h2>
        <BackupLine backup={backup} />
      </section>
    </main>
  );
}

/** More than a day and a half since the last run: a night was missed. */
const isStale = (at: string) => Date.now() - Date.parse(at) > 36 * 3_600_000;

/** When the nightly copy to the backup bucket last ran, and whether it worked. */
export function BackupLine({ backup }: { backup: Backup }) {
  if (!backup?.ran_at) return <p className="t-body text-ink-muted">Not set up yet.</p>;
  const stale = isStale(backup.ran_at);
  const ok = backup.ok && !stale;
  return (
    <div className={`rounded-[14px] border-2 p-4 ${ok ? "border-line bg-paper-raised" : "border-coral bg-coral-soft"}`}>
      <p className="t-body font-semibold">
        {ok ? `Backed up ${timeAgo(backup.ran_at)}` : stale ? `Last backup ${timeAgo(backup.ran_at)}` : "Last night's backup had a problem"}
      </p>
      <p className="t-body text-ink-muted">
        {ok
          ? `${backup.photos} photos and videos are copied to a separate place every night, with the captions and comments. Nothing there can be deleted for 30 days.${backup.note ? ` ${backup.note}` : ""}`
          : backup.note || "It should run every night. If this stays, something needs a look."}
      </p>
    </div>
  );
}
