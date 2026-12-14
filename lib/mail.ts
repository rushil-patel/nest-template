import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import nodemailer from "nodemailer";
import type Mail from "nodemailer/lib/mailer";
import { APP_NAME } from "./brand";

/**
 * Sends app email (the Sunday letter) through the same mailbox as the sign-in codes: SMTP_HOST, SMTP_PORT,
 * SMTP_USER, SMTP_PASS. Without SMTP_HOST (local development) nothing is sent: each message is saved under
 * DEV_MAIL_DIR (default: the system temp folder, nest-dev-mail) as an .eml, plus an .html with its pictures inlined, to open in a browser.
 */
export async function sendMail(message: Mail.Options) {
  const host = process.env.SMTP_HOST;
  if (!host) {
    if (process.env.VERCEL) throw new Error("SMTP_HOST isn't set, so email can't be sent.");
    return saveLocally(message);
  }
  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await transport.sendMail({ from: process.env.MAIL_FROM || `${APP_NAME} <${process.env.SMTP_USER}>`, ...message });
}

async function saveLocally(message: Mail.Options) {
  const dir = process.env.DEV_MAIL_DIR || path.join(os.tmpdir(), "nest-dev-mail");
  await mkdir(dir, { recursive: true });
  const raw = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({ from: `${APP_NAME} <app@localhost>`, ...message });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${String(message.to).replace(/[^a-z0-9]+/gi, "_")}`;
  await writeFile(path.join(dir, `${name}.eml`), raw.message as Buffer);
  let html = String(message.html ?? "");
  for (const a of message.attachments ?? []) {
    if (a.cid && Buffer.isBuffer(a.content)) html = html.replaceAll(`cid:${a.cid}`, `data:${a.contentType};base64,${a.content.toString("base64")}`);
  }
  await writeFile(path.join(dir, `${name}.html`), html);
}
