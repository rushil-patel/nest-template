/** Monthly portraits: shared by the server and the browser. Dates are YYYY-MM-DD in the family's zone. */

export type Portrait = { month: number; mediaId: string; full: string; thumb: string; width: number; height: number; takenAt: string; thumbhash: string | null };

const pad = (n: number) => String(n).padStart(2, "0");

/** The day someone turns `month` months old. Born on the 31st: the last day of shorter months. */
export function monthDay(birth: string, month: number) {
  const [y, m, d] = birth.split("-").map(Number);
  const total = m - 1 + month;
  const yy = y + Math.floor(total / 12), mm = (total % 12) + 1;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${pad(mm)}-${pad(Math.min(d, last))}`;
}

/** How many monthly days have come so far, today included (0 on the day they were born). */
export function monthsOld(birth: string, today: string) {
  if (today < birth) return -1;
  const [y1, m1] = birth.split("-").map(Number);
  const [y2, m2] = today.split("-").map(Number);
  let n = (y2 - y1) * 12 + (m2 - m1);
  if (monthDay(birth, n) > today) n -= 1;
  return n;
}

/** "Day one", "1 month", "1 year", "1 year, 2 months". */
export function monthLabel(month: number) {
  if (month === 0) return "Day one";
  const y = Math.floor(month / 12), r = month % 12;
  const mo = (n: number) => `${n} month${n === 1 ? "" : "s"}`;
  const yr = (n: number) => `${n} year${n === 1 ? "" : "s"}`;
  if (!y) return mo(r);
  return r ? `${yr(y)}, ${mo(r)}` : yr(y);
}

/** Days between two dates, b - a. */
export function daysBetween(a: string, b: string) {
  const t = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}
