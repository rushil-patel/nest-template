/**
 * Freehand sticker strokes: smoothing on the way in, a compact text format for storage, and smooth curves
 * on the way out. Shared by the browser (drawing) and the server (checking what's saved).
 *
 * Storage: strokes joined by ";". Each stroke is three characters, then its points:
 *   colour (1-c, the sticker palette), width (1-9), fill (0 line, 1 filled shape), then " x y x y ...",
 * with whole-number coordinates on a 0-200 canvas. Only numbers, so a saved sticker can never carry markup.
 */

export const CANVAS = 200;
export const MAX_STROKES = 40;
export const MAX_POINTS = 120; // per stroke, after smoothing
export const MAX_LENGTH = 8000;

export type Pt = [number, number];
export type Stroke = { color: number; width: number; fill: boolean; points: Pt[] };

/** Brush widths people pick from, as width codes (drawn at code × 3 units). */
export const BRUSHES = [
  { code: 2, label: "Thin" },
  { code: 4, label: "Medium" },
  { code: 7, label: "Bold" },
] as const;
export const strokeWidth = (code: number) => code * 3;

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Even spacing, so fast and slow parts of a stroke smooth the same way. */
function resample(points: Pt[], step: number): Pt[] {
  if (points.length < 2) return points;
  const out: Pt[] = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1];
    const b = points[i];
    let d = dist(a, b);
    while (carry + d >= step) {
      const t = (step - carry) / d;
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(a);
      d = dist(a, b);
      carry = 0;
    }
    carry += d;
  }
  const last = points[points.length - 1];
  if (dist(out[out.length - 1], last) > step / 3) out.push(last);
  return out;
}

/** Moving average: takes out the wobble of a finger. Ends stay where they were (unless closed). */
function average(points: Pt[], radius: number, closed: boolean): Pt[] {
  const n = points.length;
  if (n < 3) return points;
  return points.map((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return p;
    let x = 0, y = 0, c = 0;
    for (let k = -radius; k <= radius; k++) {
      let j = i + k;
      if (closed) j = (j + n) % n;
      else if (j < 0 || j >= n) continue;
      x += points[j][0];
      y += points[j][1];
      c++;
    }
    return [x / c, y / c] as Pt;
  });
}

/** Ramer-Douglas-Peucker: keeps the points that matter, so nearly straight runs become straight. */
function simplify(points: Pt[], epsilon: number): Pt[] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  let worst = 0, at = 0;
  const len = dist(a, b);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const d = len === 0 ? dist(p, a) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len;
    if (d > worst) [worst, at] = [d, i];
  }
  if (worst <= epsilon) return [a, b];
  return [...simplify(points.slice(0, at + 1), epsilon).slice(0, -1), ...simplify(points.slice(at), epsilon)];
}

const clamp = (v: number) => Math.max(0, Math.min(CANVAS, Math.round(v)));

/**
 * A raw finger stroke (canvas units) becomes a clean one: evenly spaced, de-wobbled, reduced to the points
 * that shape it. A tap stays a dot. A filled stroke is treated as a closed loop.
 */
export function tidyStroke(raw: Pt[], fill: boolean): Pt[] {
  if (!raw.length) return [];
  const span = raw.reduce((m, p) => Math.max(m, dist(p, raw[0])), 0);
  if (span < 3) return [[clamp(raw[0][0]), clamp(raw[0][1])], [clamp(raw[0][0]), clamp(raw[0][1])]];
  let pts = resample(raw, 3);
  pts = average(pts, 3, fill);
  pts = average(pts, 2, fill);
  pts = simplify(pts, fill ? 1.6 : 1.2);
  // Still too many points (a very long scribble): simplify harder until it fits.
  for (let e = 2; pts.length > MAX_POINTS; e *= 1.5) pts = simplify(pts, e);
  const out = pts.map(([x, y]) => [clamp(x), clamp(y)] as Pt);
  // Drop repeats that rounding made.
  return out.filter((p, i) => i === 0 || p[0] !== out[i - 1][0] || p[1] !== out[i - 1][1] || i === out.length - 1);
}

export function encodeStrokes(strokes: Stroke[]) {
  return strokes.map((s) => `${s.color.toString(16)}${s.width}${s.fill ? 1 : 0} ${s.points.map((p) => `${p[0]} ${p[1]}`).join(" ")}`).join(";");
}

/** Reads stored strokes, or returns null if anything about them is off. */
export function parseStrokes(text: string): Stroke[] | null {
  if (!text || text.length > MAX_LENGTH) return null;
  const parts = text.split(";");
  if (parts.length > MAX_STROKES) return null;
  const strokes: Stroke[] = [];
  for (const part of parts) {
    const m = /^([1-9a-c])([1-9])([01])((?: \d{1,3})+)$/.exec(part);
    if (!m) return null;
    const nums = m[4].trim().split(" ").map(Number);
    if (nums.length % 2 || nums.length / 2 > MAX_POINTS || nums.some((n) => n > CANVAS)) return null;
    const points: Pt[] = [];
    for (let i = 0; i < nums.length; i += 2) points.push([nums[i], nums[i + 1]]);
    strokes.push({ color: parseInt(m[1], 16), width: Number(m[2]), fill: m[3] === "1", points });
  }
  return strokes.length ? strokes : null;
}

const f = (n: number) => Math.round(n * 10) / 10;

/** Smooth curve through the points (Catmull-Rom as cubic Béziers), closed for filled shapes. */
export function strokePath(points: Pt[], closed: boolean) {
  const n = points.length;
  if (n === 0) return "";
  if (n <= 2) return `M${points[0][0]} ${points[0][1]}L${points[n - 1][0]} ${points[n - 1][1]}${closed ? "Z" : ""}`;
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${points[0][0]} ${points[0][1]}`;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${p2[0]} ${p2[1]}`;
  }
  return closed ? d + "Z" : d;
}

/**
 * A square around everything drawn (stroke thickness included), so every sticker fills its frame, plus the
 * die-cut edge to draw at that scale.
 */
export function sketchFrame(strokes: Stroke[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of strokes) {
    const r = strokeWidth(s.width) / 2;
    for (const [x, y] of s.points) [x0, y0, x1, y1] = [Math.min(x0, x - r), Math.min(y0, y - r), Math.max(x1, x + r), Math.max(y1, y + r)];
  }
  const inner = Math.max(x1 - x0, y1 - y0, 24);
  const edge = Math.max(5, inner * 0.07);
  const size = inner + edge * 2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { viewBox: `${f(cx - size / 2)} ${f(cy - size / 2)} ${f(size)} ${f(size)}`, edge: f(edge) };
}
