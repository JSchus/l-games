import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { HttpError } from "@/lib/api";
import { env } from "@/lib/env";
import { createSession, deleteSession, playerForSession } from "@/lib/db/rbb-store";
import type { RbbPlayer } from "@/lib/db/schema";

/**
 * Raise, Buy, Battle sign-in: scrypt-hashed passwords and a random session
 * token in an HttpOnly cookie (only its hash is stored).
 */

const COOKIE = "rbb_session";
const SESSION_DAYS = 30;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 32, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const key = await scryptAsync(password, Buffer.from(salt, "base64"));
  const want = Buffer.from(hash, "base64");
  return key.length === want.length && timingSafeEqual(key, want);
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

function readCookie(req: Request): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return undefined;
}

/** The game needs the database; without it, it says it opens soon. */
export function requireDb() {
  if (!env().DATABASE_URL) throw new HttpError(503, "The dragon worlds open soon!");
}

/** Starts a session and returns the Set-Cookie header for it. */
export async function startSession(playerId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await createSession(hashToken(token), playerId, expires);
  return `${COOKIE}=${token}; Path=/l-games; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86_400}`;
}

export async function endSession(req: Request): Promise<string> {
  const token = readCookie(req);
  if (token) await deleteSession(hashToken(token));
  return `${COOKIE}=; Path=/l-games; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

/** The signed-in player, or a 401. */
export async function currentPlayer(req: Request): Promise<RbbPlayer> {
  requireDb();
  const token = readCookie(req);
  const player = token ? await playerForSession(hashToken(token)) : undefined;
  if (!player) throw new HttpError(401, "Please sign in.");
  return player;
}
