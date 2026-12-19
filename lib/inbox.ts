import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { gameIdeas, gameUpdates } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { ideaEmail } from "@/lib/idea-email";
import { updateEmail } from "@/lib/update-email";

/**
 * The reviewers' inbox: every idea and update request sent in, behind a
 * password John sets in Vercel (INBOX_PASSWORD). The cookie holds an HMAC of
 * a fixed label keyed by the password, so changing the password signs everyone out.
 */

export const INBOX_COOKIE = "inbox_session";
export const STATUSES = ["new", "planned", "built", "skipped"] as const;
export type Status = (typeof STATUSES)[number];

const token = (password: string) => createHmac("sha256", password).update("l-games-inbox-v1").digest("base64url");

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Is the inbox set up at all (a password in Vercel, and a database)? */
export const inboxReady = () => !!env().INBOX_PASSWORD && !!env().DATABASE_URL;

export function checkPassword(password: string): boolean {
  const real = env().INBOX_PASSWORD;
  return !!real && same(token(password), token(real));
}

/** The Set-Cookie header after a correct password (30 days, this site's /l-games only). */
export function sessionCookie(): string {
  return `${INBOX_COOKIE}=${token(env().INBOX_PASSWORD!)}; Path=/l-games; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * 86_400}`;
}
export const signOutCookie = () => `${INBOX_COOKIE}=; Path=/l-games; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

/** Does this cookie value open the inbox? */
export function validSession(value: string | undefined): boolean {
  const real = env().INBOX_PASSWORD;
  return !!real && !!value && same(value, token(real));
}

export function cookieFrom(req: Request): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === INBOX_COOKIE) return v.join("=");
  }
  return undefined;
}

/** Everything in the inbox, newest first, each with the text to paste into a Claude session. */
export async function inboxItems() {
  const [ideas, updates] = await Promise.all([
    db().select().from(gameIdeas).orderBy(desc(gameIdeas.createdAt)).limit(500),
    db().select().from(gameUpdates).orderBy(desc(gameUpdates.createdAt)).limit(500),
  ]);
  return {
    ideas: ideas.map((i) => ({
      id: i.id,
      status: i.status as Status,
      createdAt: i.createdAt.toISOString(),
      device: i.deviceId.slice(0, 6),
      title: i.title || "(no name yet)",
      description: i.description,
      copy: ideaEmail(i.id, { ...i, device: i.deviceId }).text,
    })),
    updates: updates.map((u) => ({
      id: u.id,
      status: u.status as Status,
      createdAt: u.createdAt.toISOString(),
      device: u.deviceId.slice(0, 6),
      game: u.game,
      kind: u.kind,
      directions: u.directions,
      copy: updateEmail(u.id, { ...u, device: u.deviceId }).text,
    })),
  };
}
export type InboxItems = Awaited<ReturnType<typeof inboxItems>>;

export async function setStatus(type: "idea" | "update", id: string, status: Status): Promise<boolean> {
  const table = type === "idea" ? gameIdeas : gameUpdates;
  const rows = await db().update(table).set({ status }).where(eq(table.id, id)).returning({ id: table.id });
  return rows.length > 0;
}
