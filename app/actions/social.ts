"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { actor } from "@/lib/auth";
import { notifyReaction } from "@/lib/notify";
import { loadComments } from "@/lib/feed";
import type { Comment } from "@/lib/types";
import { isBuiltIn, isCustomId, SHAPES, TONES, type CustomSticker, type WordShape, type WordTone } from "@/lib/stickers";
import { encodeStrokes, parseStrokes } from "@/lib/sketch";
import type { Result } from "./auth";

/** Put a sticker on a moment, or take yours off. Up to three each (the database enforces it too). */
export async function setSticker(postId: string, sticker: string, on: boolean): Promise<Result> {
  const me = await actor();
  if (!isBuiltIn(sticker) && !isCustomId(sticker)) return { ok: false, error: "That sticker isn't in the book." };
  const supabase = await createClient();
  if (on) {
    const { error } = await supabase.from("reactions").upsert({ post_id: postId, user_id: me.id, sticker }, { ignoreDuplicates: true });
    if (error) return { ok: false, error: /Three/.test(error.message) ? "Three stickers each per moment. Take one off first." : /book/.test(error.message) ? "That sticker was taken out of the book." : "Couldn't add that sticker." };
    after(() => notifyReaction("reaction", postId, me));
  } else {
    await supabase.from("reactions").delete().eq("post_id", postId).eq("user_id", me.id).eq("sticker", sticker);
  }
  return { ok: true };
}

export type NewSticker = { kind: "pixel"; px: string } | { kind: "sketch"; strokes: string } | { kind: "words"; words: string; tone: WordTone; shape: WordShape };

/** Add a sticker to the family book. Stored as drawing data only (see 0006_stickers.sql). */
export async function createSticker(input: NewSticker): Promise<{ ok: true; sticker: CustomSticker } | { ok: false; error: string }> {
  const me = await actor();
  let row: { kind: "pixel"; px: string } | { kind: "sketch"; strokes: string } | { kind: "words"; words: string; tone: WordTone; shape: WordShape } | null = null;
  if (input.kind === "pixel") {
    if (/^[0-9a-c]{256}$/.test(input.px) && /[1-9a-c]/.test(input.px)) row = { kind: "pixel", px: input.px };
  } else if (input.kind === "sketch") {
    // Read and rewrite, so only the exact format the app draws is ever stored.
    const strokes = typeof input.strokes === "string" ? parseStrokes(input.strokes) : null;
    if (strokes) row = { kind: "sketch", strokes: encodeStrokes(strokes) };
  } else if (input.words.trim() && input.words.trim().length <= 18 && (TONES as readonly string[]).includes(input.tone) && (SHAPES as readonly string[]).includes(input.shape)) {
    row = { kind: "words", words: input.words.trim(), tone: input.tone, shape: input.shape };
  }
  if (!row) return { ok: false, error: input.kind !== "words" ? "Draw something first." : "Write a few words (up to 18 letters)." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("stickers").insert({ ...row, created_by: me.id }).select("id, kind, px, words, tone, shape, strokes, created_by").single();
  if (error || !data) return { ok: false, error: error && /tomorrow/.test(error.message) ? "That's a lot of stickers for one day. Try again tomorrow." : "The sticker wasn't saved. Try again." };
  // No page refresh here: it would overwrite the sticker the card is about to put on. The book updates in place.
  return { ok: true, sticker: { ...(data as Omit<CustomSticker, "removed">), removed: false } };
}

/** Take a sticker out of the book (its maker, or a parent). Stickers already on moments stay. */
export async function removeSticker(id: string): Promise<Result> {
  await actor();
  if (!isCustomId(id)) return { ok: false, error: "Built-in stickers stay in the book." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("stickers").update({ removed_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "Only the person who made it, or a parent, can remove it." };
  return { ok: true };
}

export async function addComment(postId: string, body: string): Promise<{ ok: true; comments: Comment[] } | { ok: false; error: string }> {
  const me = await actor();
  const text = body.trim().slice(0, 1000);
  if (!text) return { ok: false, error: "Write something first." };
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({ post_id: postId, user_id: me.id, body: text });
  if (error) return { ok: false, error: "Your comment wasn't posted. Try again." };
  after(() => notifyReaction("comment", postId, me, text.slice(0, 140)));
  revalidatePath(`/p/${postId}`);
  return { ok: true, comments: await loadComments(me.id, postId) };
}

export async function deleteComment(id: string, postId: string): Promise<Result> {
  await actor();
  const supabase = await createClient();
  const { error } = await supabase.from("comments").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't delete that comment." };
  revalidatePath(`/p/${postId}`);
  return { ok: true };
}

export async function markAllRead(): Promise<Result> {
  const me = await actor();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Look up stickers made since the app loaded its book (the ids come from moments on screen). */
export async function fetchStickers(ids: string[]): Promise<CustomSticker[]> {
  await actor();
  const wanted = ids.filter(isCustomId).slice(0, 50);
  if (!wanted.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("stickers").select("id, kind, px, words, tone, shape, strokes, created_by, removed_at").in("id", wanted);
  return (data ?? []).map(({ removed_at, ...s }) => ({ ...s, removed: !!removed_at }) as CustomSticker);
}
