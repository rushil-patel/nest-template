const DAY = 86_400_000;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function parseBirth(birth: string) {
  const [y, m, d] = birth.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function plural(n: number, w: string) {
  return `${n} ${w}${n === 1 ? "" : "s"}`;
}

function monthsBetween(a: Date, b: Date) {
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return m;
}

export function daysOld(birth: string, at: Date | string) {
  return Math.round((startOfDay(new Date(at)).getTime() - parseBirth(birth).getTime()) / DAY);
}

/** "Born today", "3 weeks, 2 days old", "4 months old", "1 year, 2 months old". */
export function ageLabel(birth: string, at: Date | string) {
  const days = daysOld(birth, at);
  if (days < 0) return plural(-days, "day") + " to go";
  if (days === 0) return "Born today";
  if (days < 14) return plural(days, "day") + " old";
  if (days < 7 * 13) {
    const w = Math.floor(days / 7), r = days % 7;
    return `${plural(w, "week")}${r ? `, ${plural(r, "day")}` : ""} old`;
  }
  const months = monthsBetween(parseBirth(birth), startOfDay(new Date(at)));
  if (months < 24) {
    if (months < 12) return plural(months, "month") + " old";
    const y = Math.floor(months / 12), r = months % 12;
    return `${plural(y, "year")}${r ? `, ${plural(r, "month")}` : ""} old`;
  }
  return plural(Math.floor(months / 12), "year") + " old";
}

/** Feed section for a moment: big type on the left, small detail on the right. */
export function ageSection(birth: string, at: Date | string): { key: string; big: string; small: string } {
  const days = daysOld(birth, at);
  if (days < 0) return { key: "before", big: "Before", small: "waiting for you" };
  if (days === 0) return { key: "d0", big: "Day one", small: "hello, world" };
  if (days < 14) return { key: `d${days}`, big: plural(days, "day"), small: "old" };
  if (days < 7 * 13) {
    const w = Math.floor(days / 7);
    return { key: `w${w}`, big: plural(w, "week"), small: "old" };
  }
  const months = monthsBetween(parseBirth(birth), startOfDay(new Date(at)));
  if (months < 24) return { key: `m${months}`, big: plural(months, "month"), small: "old" };
  const y = Math.floor(months / 12);
  return { key: `y${y}`, big: plural(y, "year"), small: "old" };
}

/** AgeCounter units, the way people say them: days under 2 weeks, weeks under 3 months, then months, then years. */
export function ageCount(birth: string, at: Date | string): { value: number; unit: string; suffix: boolean } {
  const days = daysOld(birth, at);
  const u = (n: number, w: string) => (n === 1 ? w : `${w}s`);
  if (days < 0) return { value: -days, unit: `${u(-days, "day")} to go`, suffix: false };
  if (days < 14) return { value: days, unit: u(days, "day"), suffix: true };
  if (days < 7 * 13) {
    const w = Math.floor(days / 7);
    return { value: w, unit: u(w, "week"), suffix: true };
  }
  const months = monthsBetween(parseBirth(birth), startOfDay(new Date(at)));
  if (months < 24) return { value: months, unit: u(months, "month"), suffix: true };
  const y = Math.floor(months / 12);
  return { value: y, unit: u(y, "year"), suffix: true };
}

/**
 * When a moment happened, the way you'd say it: "Today", "Yesterday", "Tuesday" within the week,
 * then "Dec 5" (with the year once it's a different year).
 */
export function whenLabel(at: Date | string, now: Date = new Date()) {
  const d = new Date(at);
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / DAY);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** The chapter a moment belongs to: the baby's age when there's a birth date, otherwise the month. `byWeek` for the gallery. */
export function periodFor(birth: string | null, at: string, byWeek = false): { key: string; big: string; small: string } {
  if (birth && byWeek) {
    // The gallery groups the first two weeks by week too, so there are no one-photo chapters per day.
    const days = daysOld(birth, at);
    if (days >= 0 && days < 7) return { key: "w0", big: "First week", small: "" };
    if (days >= 7 && days < 14) return { key: "w1", big: "1 week", small: "old" };
  }
  if (birth) return ageSection(birth, at);
  const d = new Date(at);
  return { key: at.slice(0, 7), big: d.toLocaleDateString(undefined, { month: "long" }), small: String(d.getFullYear()) };
}
