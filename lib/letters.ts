/** Letters to the baby: shared by the server and the browser. */

export type Envelope = {
  id: string;
  from: string; // call name, or "You"
  authorId: string;
  occasion: string;
  openOn: string | null; // YYYY-MM-DD
  openedAt: string | null;
  createdAt: string;
  /** Opened: its day has come, or the parents unsealed it. */
  open: boolean;
  /** The signed-in person may read it: they wrote it, or they're a parent. */
  readable: boolean;
  mine: boolean;
};

export type Letter = Envelope & {
  body: string | null;
  audio: string | null; // signed URL
  audioType: string | null;
  audioSeconds: number | null;
};

/** Today's date where the family lives, as YYYY-MM-DD. */
export function todayIn(tz: string, at = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function isOpen(l: { openOn: string | null; openedAt: string | null }, today: string) {
  return !!l.openedAt || (!!l.openOn && l.openOn <= today);
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function addYears(date: string, years: number) {
  const [y, m, d] = date.split("-").map(Number);
  return `${String(y + years).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export type Occasion = { key: string; label: string; openOn: string | null };

/** The choices on the writing page: birthdays still to come, then the days with no date. */
export function occasions(birth: string | null, today: string): Occasion[] {
  const birthdays = birth
    ? [1, 5, 10, 13, 16, 18, 21]
        .map((n) => ({ key: `b${n}`, label: `${ordinal(n)} birthday`, openOn: addYears(birth, n) }))
        .filter((o) => o.openOn > today)
    : [];
  return [...birthdays, { key: "wedding", label: "Wedding day", openOn: null }, { key: "ready", label: "When they're ready", openOn: null }];
}

/** "6 December 2044". */
export function longDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** How far off a day is, the way people say it: "in 18 years", "in 3 months", "tomorrow". */
export function untilLine(date: string, today: string) {
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = date.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) months -= 1;
  if (months >= 24) return `in ${Math.floor(months / 12)} years`;
  if (months >= 12) return "in a year";
  if (months >= 2) return `in ${months} months`;
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  return `in ${Math.round(days / 7)} weeks`;
}

/** Longest voice note, in seconds. */
export const MAX_VOICE = 600;

export const VOICE_TYPES: Record<string, string> = { "audio/mp4": "m4a", "audio/aac": "m4a", "audio/webm": "webm", "audio/ogg": "ogg" };

export function dayAfter(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
