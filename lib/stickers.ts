/** Sticker data shared by the server and the browser. Drawing lives in components/StickerArt.tsx. */

export const GRID = 16;

/** The pixel palette: cell value 1-12 (0 is empty). Fixed colours: a sticker is a physical thing, not themed. */
export const PALETTE = [
  { name: "Coral", hex: "#ff6b4a" },
  { name: "Sunny", hex: "#ffc94a" },
  { name: "Sprout", hex: "#6cc8a1" },
  { name: "Sky", hex: "#7cb8ff" },
  { name: "Bubblegum", hex: "#ff9ec4" },
  { name: "Ink", hex: "#2d2a32" },
  { name: "White", hex: "#ffffff" },
  { name: "Kraft", hex: "#c49a6c" },
  { name: "Plum", hex: "#9b6bd1" },
  { name: "Peach", hex: "#f6c9a8" },
  { name: "Cocoa", hex: "#8a5a3c" },
  { name: "Pebble", hex: "#b8b2a7" },
] as const;

export const TONES = ["coral", "sunny", "sprout", "sky", "bubblegum", "ink"] as const;
export type WordTone = (typeof TONES)[number];
export const TONE_HEX: Record<WordTone, { fill: string; text: string }> = {
  coral: { fill: "#ff6b4a", text: "#ffffff" },
  sunny: { fill: "#ffc94a", text: "#2d2a32" },
  sprout: { fill: "#6cc8a1", text: "#2d2a32" },
  sky: { fill: "#7cb8ff", text: "#2d2a32" },
  bubblegum: { fill: "#ff9ec4", text: "#2d2a32" },
  ink: { fill: "#2d2a32", text: "#ffffff" },
};
export const SHAPES = ["round", "pill", "burst"] as const;
export type WordShape = (typeof SHAPES)[number];

export type CustomSticker = {
  id: string;
  kind: "pixel" | "words" | "sketch";
  px: string | null;
  /** Smoothed freehand strokes (lib/sketch.ts format). */
  strokes: string | null;
  words: string | null;
  tone: WordTone | null;
  shape: WordShape | null;
  created_by: string;
  removed: boolean;
};

/** Built-in drawings (pictures) and word stickers, in the order the sticker book shows them. */
export const BUILT_IN = [
  { id: "heart", label: "Heart" },
  { id: "duck", label: "Duck" },
  { id: "star", label: "Star" },
  { id: "sun", label: "Sunshine" },
  { id: "flower", label: "Flower" },
  { id: "rainbow", label: "Rainbow" },
  { id: "aww", label: "Aww", words: "Aww!", tone: "bubblegum", shape: "pill" },
  { id: "cutie", label: "Cutie", words: "Cutie", tone: "sky", shape: "round" },
  { id: "love", label: "Love", words: "Love", tone: "coral", shape: "burst" },
  { id: "wow", label: "Wow", words: "Wow", tone: "sunny", shape: "burst" },
] as const satisfies readonly { id: string; label: string; words?: string; tone?: WordTone; shape?: WordShape }[];

export type BuiltInId = (typeof BUILT_IN)[number]["id"];
export const isBuiltIn = (id: string): id is BuiltInId => BUILT_IN.some((b) => b.id === id);
export const isCustomId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);

/** Most stickers one person can put on one moment (the database enforces it too). */
export const PER_POST = 3;

export function emptyGrid() {
  return "0".repeat(GRID * GRID);
}
