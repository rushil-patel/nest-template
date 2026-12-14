import { APP_NAME } from "@/lib/brand";
export const dynamic = "force-static";

export default function Offline() {
  return (
    <main className="pt-safe flex min-h-dvh flex-col items-start justify-end gap-3 px-4 pb-16">
      <h1 className="t-display-lg">No signal</h1>
      <p className="t-body-lg max-w-[28ch] text-ink-muted">{APP_NAME} needs a connection to load new moments. It will pick up where you left off.</p>
    </main>
  );
}
