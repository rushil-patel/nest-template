"use client";

import Link from "next/link";
import { BackupLine, type Backup } from "./export/ExportView";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { signOut } from "@/app/actions/auth";
import { prepareAvatar, sendTestPush, setAvatar, setWeeklyEmail, updateMe, updateSettings } from "@/app/actions/me";
import { avatarBlob, upload } from "@/lib/image";
import { Avatar } from "@/components/Avatar";
import { Button, ErrorLine, Field, Spinner } from "@/components/ui";
import { isIOS, isStandalone, usePush } from "@/components/push";
import { APP_NAME } from "@/lib/brand";

type Props = { name: string; nickname: string; line: string; avatar: string | null; isParent: boolean; weeklyEmail: boolean; babyName: string; birth: string; backup?: Backup };

export function MeView({ name: initialName, nickname: initialNick, line, avatar, isParent, weeklyEmail, babyName: initialBaby, birth: initialBirth, backup = null }: Props) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName);
  const [nick, setNick] = useState(initialNick);
  const [baby, setBaby] = useState(initialBaby);
  const [birth, setBirth] = useState(initialBirth);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, start] = useTransition();
  const push = usePush();

  const dirty = name !== initialName || nick !== initialNick || baby !== initialBaby || birth !== initialBirth;

  const save = () =>
    start(async () => {
      setError(null);
      const r = await updateMe({ display_name: name, nickname: nick });
      if (!r.ok) return setError(r.error);
      if (isParent && (baby !== initialBaby || birth !== initialBirth)) {
        const s = await updateSettings({ baby_name: baby, birth_date: birth || null });
        if (!s.ok) return setError(s.error);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
      router.refresh();
    });

  const pickAvatar = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    try {
      const blob = await avatarBlob(f);
      const { key, url } = await prepareAvatar();
      await upload(url, blob, () => {});
      const r = await setAvatar(key);
      if (!r.ok) setError(r.error);
      router.refresh();
    } catch {
      setError("That photo didn't upload. Try another one.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <main className="pt-safe mx-auto max-w-md px-4 pb-10">
      <header className="flex flex-col items-start pt-12 pb-8">
        <button onClick={() => file.current?.click()} className="relative mb-4 rounded-full transition-transform duration-[140ms] active:scale-95" aria-label="Change photo">
          <Avatar name={name} src={avatar} size={96} />
          {uploading && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-on-mat/50 text-mat">
              <Spinner />
            </span>
          )}
          <span className="t-label absolute -right-1 bottom-0 rounded-full border-2 border-edge bg-paper-raised px-2 text-ink">Edit</span>
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pickAvatar(e.target.files?.[0])} />
        <h1 className="t-display-lg">{initialNick || initialName.split(" ")[0]}</h1>
        <p className="t-body mt-1 text-ink-muted">{line}</p>
      </header>

      <section className="space-y-4">
        <Field label="Your name" value={name} onChange={(e) => setName(e.target.value)} />
        {isParent && (
          <>
            <Field label="What the baby calls you" placeholder="Mama, Papa" value={nick} onChange={(e) => setNick(e.target.value)} />
            <Field label="Baby's name" value={baby} onChange={(e) => setBaby(e.target.value)} />
            <Field label="Birthday" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} />
          </>
        )}
        <ErrorLine>{error}</ErrorLine>
        {dirty && (
          <Button variant="primary" block busy={busy} onClick={save}>
            {saved ? "Saved" : "Save changes"}
          </Button>
        )}
      </section>

      {isParent && (
        <section className="mt-10">
          <h2 className="t-heading mb-3">Keeping everything safe</h2>
          <BackupLine backup={backup} />
          <Link href="/me/export" className="lp-btn lp-btn--secondary lp-btn--md lp-btn--block mt-3">
            Download everything
          </Link>
        </section>
      )}

      {isParent && (
        <section className="mt-10">
          <h2 className="t-heading mb-3">Sunday email</h2>
          <p className="t-body text-ink-muted">Each Sunday, the week&apos;s moments go to anyone who hasn&apos;t seen them, once one of you sends it.</p>
          <Link href="/email" className="lp-btn lp-btn--secondary lp-btn--md lp-btn--block mt-3">
            This week&apos;s email
          </Link>
        </section>
      )}

      <section className="mt-10">
        <h2 className="t-heading mb-3">Notifications</h2>
        <div className="rounded-[14px] border-2 border-line bg-paper-raised p-4">
          {push.status === "needs-install" && <p className="t-body">On iPhone, add {APP_NAME} to your Home Screen first: tap Share in Safari, then Add to Home Screen. Then open it from there and turn notifications on here.</p>}
          {push.status === "unsupported" && <p className="t-body">This browser can&apos;t show notifications.{isIOS() && !isStandalone() ? ` Open ${APP_NAME} from your Home Screen.` : ""}</p>}
          {push.status === "denied" && <p className="t-body">Notifications are blocked. Turn them on for {APP_NAME} in your phone&apos;s Settings, then come back here.</p>}
          {(push.status === "default" || push.status === "granted") && (
            <div className="flex items-center justify-between gap-4">
              <p className="t-body">{push.subscribed ? "On for this device. You'll hear about new posts and replies." : "Get a notification on this device when something new is posted."}</p>
              <Toggle label="Notifications on this device" on={push.subscribed} onChange={(v) => (v ? push.enable() : push.disable())} />
            </div>
          )}
          {push.subscribed && <TestPush />}
          {push.status === "loading" && <div className="h-6 rounded-full bg-kraft" />}
        </div>
      </section>

      {!isParent && <WeeklyEmail initial={weeklyEmail} babyName={initialBaby} />}

      <form
        action={signOut}
        className="mt-10"
        // Photos and saved screens on this device go with the session.
        onSubmit={() => navigator.serviceWorker?.controller?.postMessage({ type: "nest:sign-out" })}
      >
        <Button type="submit" block>
          Sign out
        </Button>
      </form>
    </main>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-[56px] shrink-0 rounded-full border-2 border-edge transition-colors duration-[90ms] ${on ? "bg-sprout" : "bg-paper"}`}
    >
      <motion.span className="absolute top-[2px] left-[2px] size-6 rounded-full border-2 border-edge bg-mat" animate={{ x: on ? 24 : 0 }} transition={{ duration: 0.14, ease: [0.34, 1.56, 0.64, 1] }} />
    </button>
  );
}

function TestPush() {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 border-t-2 border-line pt-4">
      <Button size="sm" busy={busy} onClick={() => start(async () => setResult(await sendTestPush()))}>
        Send a test
      </Button>
      {result ? (
        <p className={`t-body min-w-0 flex-1 ${result.ok ? "text-ink" : "text-danger"}`} role="status">
          {result.message}
        </p>
      ) : (
        <p className="t-body min-w-0 flex-1 text-ink-muted">Check this phone gets notifications.</p>
      )}
    </div>
  );
}

/** Guests: the Sunday email with the week's moments they haven't seen. Saved as soon as it's flipped. */
function WeeklyEmail({ initial, babyName }: { initial: boolean; babyName: string }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const flip = (v: boolean) => {
    setOn(v);
    setError(null);
    setWeeklyEmail(v).then((r) => {
      if (r.ok) return;
      setOn(!v);
      setError(r.error);
    });
  };
  return (
    <section className="mt-10">
      <h2 className="t-heading mb-3">Sunday email</h2>
      <div className="rounded-[14px] border-2 border-line bg-paper-raised p-4">
        <div className="flex items-center justify-between gap-4">
          <p className="t-body">On Sundays, an email with the week&apos;s moments of {babyName} you haven&apos;t seen yet. None if you&apos;re all caught up.</p>
          <Toggle label="Sunday email" on={on} onChange={flip} />
        </div>
        <ErrorLine>{error}</ErrorLine>
      </div>
    </section>
  );
}
