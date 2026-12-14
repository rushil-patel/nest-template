import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/supabase/admin";
import { checkUnsubscribe } from "@/lib/digest";

/**
 * Turns the Sunday email off from a signed link: mail apps' one-click "Unsubscribe" posts here directly, and
 * the /unsubscribe page's button does too. No sign-in needed; the signature only works for that one person.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const u = url.searchParams.get("u") ?? "";
  const t = url.searchParams.get("t") ?? "";
  const fromPage = url.searchParams.get("from") === "page";
  if (!checkUnsubscribe(u, t)) return new Response("This link isn't valid.", { status: 400 });
  await createAdmin().from("profiles").update({ weekly_email: false }).eq("id", u);
  if (fromPage) return NextResponse.redirect(new URL(`/unsubscribe?done=1`, url), 303);
  return new Response("Unsubscribed");
}
