// Creates (or promotes) a parent account. Run once per parent:
//   node --env-file=.env.local scripts/add-parent.mjs you@example.com "Your Name" Mom
import { createClient } from "@supabase/supabase-js";

const [email, name, relationship = "Parent"] = process.argv.slice(2);
if (!email || !name) {
  console.error('Usage: node --env-file=.env.local scripts/add-parent.mjs <email> "<full name>" [Mom|Dad|Parent]');
  process.exit(1);
}
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let { data: created, error } = await admin.auth.admin.createUser({ email: email.toLowerCase(), email_confirm: true });
let id = created?.user?.id;
if (error?.code === "email_exists") {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  id = data.users.find((u) => u.email === email.toLowerCase())?.id;
} else if (error) {
  console.error(error.message);
  process.exit(1);
}
const { error: pErr } = await admin.from("profiles").upsert({ id, display_name: name, role: "parent", circle: "family", relationship });
if (pErr) {
  console.error(pErr.message);
  process.exit(1);
}
console.log(`${name} <${email}> is a parent. Sign in at /login with this email.`);
