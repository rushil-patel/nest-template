// Fills the deploy templates with this family's settings and writes them to deploy/out (git-ignored).
//   node --env-file=.env.production.local scripts/prepare-deploy.mjs
// Then (see SETUP.md):
//   npx wrangler r2 bucket cors set <bucket> --file deploy/out/r2-cors.json
//   set -a; . ./.env.production.local; set +a; npx supabase config push --workdir deploy/out --remote=<project ref> --yes
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const env = process.env;
const values = {
  APP_URL: (env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, ""),
  APP_NAME: (env.NEXT_PUBLIC_APP_NAME || "Nest").trim(),
  SMTP_HOST: env.SMTP_HOST || "",
  SMTP_PORT: env.SMTP_PORT || "465",
};
const missing = Object.entries(values).filter(([, v]) => !v).map(([k]) => (k === "APP_URL" ? "NEXT_PUBLIC_APP_URL" : k));
if (missing.length) {
  console.error(`Set these first (in .env.production.local): ${missing.join(", ")}`);
  process.exit(1);
}
if (!/^https:\/\//.test(values.APP_URL)) {
  console.error("NEXT_PUBLIC_APP_URL should be the live https:// address, e.g. https://our-baby.vercel.app");
  process.exit(1);
}
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fill = (text, escape = (s) => s) => text.replace(/__([A-Z_]+)__/g, (m, k) => (k in values ? escape(values[k]) : m));

mkdirSync("deploy/out/supabase/templates", { recursive: true });
writeFileSync("deploy/out/r2-cors.json", fill(readFileSync("deploy/r2-cors.json", "utf8")));
writeFileSync("deploy/out/supabase/config.jsonc", fill(readFileSync("deploy/supabase/config.jsonc", "utf8"), (v) => v.replace(/["\\]/g, "\\$&")));
writeFileSync("deploy/out/supabase/templates/code.html", fill(readFileSync("deploy/supabase/templates/code.html", "utf8"), html));
console.log(`Wrote deploy/out for ${values.APP_NAME} at ${values.APP_URL}`);
