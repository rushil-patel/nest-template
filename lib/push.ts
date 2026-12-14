import "server-only";
import * as webpush from "web-push";
import { createAdmin } from "./supabase/admin";

let ready = false;
function setup() {
  if (ready) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:hello@example.com", pub, priv);
  return (ready = true);
}

export type PushPayload = { title: string; body: string; url: string; tag?: string; image?: string };

export type PushOutcome = { devices: number; sent: number; failed: number[]; configured: boolean };

/** Send to every device of these people; drops subscriptions the push service says are gone. */
export async function pushTo(userIds: string[], payload: PushPayload): Promise<PushOutcome> {
  const outcome: PushOutcome = { devices: 0, sent: 0, failed: [], configured: setup() };
  if (!userIds.length || !outcome.configured) return outcome;
  const admin = createAdmin();
  const { data: subs } = await admin.from("push_subs").select("id, endpoint, p256dh, auth").in("user_id", userIds);
  outcome.devices = subs?.length ?? 0;
  if (!subs?.length) return outcome;
  const dead: string[] = [];
  await Promise.all(
    subs.map((s) =>
      webpush
        .sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 24, urgency: "normal" },
        )
        .then(() => void outcome.sent++)
        .catch((err: { statusCode?: number; body?: string }) => {
          outcome.failed.push(err.statusCode ?? 0);
          console.error("push failed", err.statusCode, err.body);
          if (err.statusCode === 404 || err.statusCode === 410) dead.push(s.id);
        }),
    ),
  );
  if (dead.length) await admin.from("push_subs").delete().in("id", dead);
  return outcome;
}
