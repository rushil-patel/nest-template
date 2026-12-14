// Draws the default app icons (a nest with an egg, on a morning, day or night background) into
// public/icons/app. To use your own art instead, replace those PNGs with files of the same names and sizes.
//   node scripts/make-icons.mjs
import sharp from "sharp";

const looks = {
  morning: { bg: "#f8dcc8", glow: "#fbeadf" },
  day: { bg: "#cfe4f1", glow: "#e6f1f8" },
  night: { bg: "#2f3a5a", glow: "#3d4a6e" },
};
const art = ({ bg, glow }, inset) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${bg}"/>
  <circle cx="256" cy="236" r="190" fill="${glow}"/>
  <g transform="translate(256 270) scale(${inset}) translate(-256 -270)">
    <ellipse cx="256" cy="236" rx="74" ry="92" fill="#fffaf2" stroke="#2d2a32" stroke-width="12"/>
    <path d="M96 268 C120 372 392 372 416 268 Z" fill="#c8915e" stroke="#2d2a32" stroke-width="12" stroke-linejoin="round"/>
    <path d="M112 286 C170 306 342 306 400 286 M124 318 C190 338 322 338 388 318 M150 346 C210 362 302 362 362 346" fill="none" stroke="#8a5a32" stroke-width="10" stroke-linecap="round"/>
    <path d="M92 266 C140 250 372 250 420 266" fill="none" stroke="#2d2a32" stroke-width="12" stroke-linecap="round"/>
  </g>
</svg>`;

for (const [name, look] of Object.entries(looks)) {
  for (const px of [32, 96, 180, 192, 512]) {
    await sharp(Buffer.from(art(look, 1))).resize(px, px).png().toFile(`public/icons/app/${name}-${px}.png`);
  }
  // Maskable icons get cropped to a circle on Android, so the drawing sits further in.
  await sharp(Buffer.from(art(look, 0.78))).resize(512, 512).png().toFile(`public/icons/app/${name}-512-maskable.png`);
}
console.log("Icons written to public/icons/app");
