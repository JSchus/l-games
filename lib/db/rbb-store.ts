import "server-only";
import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { MAX_XP, START_SILVER } from "@/lib/dragons";
import { db } from "./index";
import { rbbDragons, rbbFights, rbbLoginFails, rbbPlayers, rbbSessions, type RbbDragon, type RbbFight, type RbbPlayer } from "./schema";

/**
 * Raise, Buy, Battle data. Silver and XP change with single SQL updates
 * (never read-then-write), so two taps at once can't spend the same silver twice.
 */

const count = sql<number>`count(*)::int`;

/** New player with the free first egg. Null when the username is taken. */
export async function createPlayer(id: string, username: string, passwordHash: string): Promise<boolean> {
  const rows = await db()
    .insert(rbbPlayers)
    .values({ id, username, usernameKey: username.toLowerCase(), passwordHash, silver: START_SILVER })
    .onConflictDoNothing()
    .returning({ id: rbbPlayers.id });
  if (!rows.length) return false;
  await db().insert(rbbDragons).values({ id: crypto.randomUUID(), playerId: id, species: 0 }).onConflictDoNothing();
  return true;
}

export async function playerByUsername(username: string): Promise<RbbPlayer | undefined> {
  const [row] = await db().select().from(rbbPlayers).where(eq(rbbPlayers.usernameKey, username.toLowerCase())).limit(1);
  return row;
}

export async function getPlayer(id: string): Promise<RbbPlayer | undefined> {
  const [row] = await db().select().from(rbbPlayers).where(eq(rbbPlayers.id, id)).limit(1);
  return row;
}

export async function signupsSince(since: Date): Promise<number> {
  const [row] = await db().select({ n: count }).from(rbbPlayers).where(gt(rbbPlayers.createdAt, since));
  return row?.n ?? 0;
}

export async function addLoginFail(username: string): Promise<void> {
  await db().insert(rbbLoginFails).values({ id: crypto.randomUUID(), usernameKey: username.toLowerCase() });
}

export async function loginFailsSince(username: string, since: Date): Promise<number> {
  const [row] = await db()
    .select({ n: count })
    .from(rbbLoginFails)
    .where(and(eq(rbbLoginFails.usernameKey, username.toLowerCase()), gt(rbbLoginFails.at, since)));
  return row?.n ?? 0;
}

export async function createSession(tokenHash: string, playerId: string, expiresAt: Date): Promise<void> {
  await db().insert(rbbSessions).values({ tokenHash, playerId, expiresAt });
}

export async function playerForSession(tokenHash: string): Promise<RbbPlayer | undefined> {
  const [row] = await db()
    .select({ player: rbbPlayers })
    .from(rbbSessions)
    .innerJoin(rbbPlayers, eq(rbbPlayers.id, rbbSessions.playerId))
    .where(and(eq(rbbSessions.tokenHash, tokenHash), gt(rbbSessions.expiresAt, new Date())))
    .limit(1);
  return row?.player;
}

export async function deleteSession(tokenHash: string): Promise<void> {
  await db().delete(rbbSessions).where(eq(rbbSessions.tokenHash, tokenHash));
}

export async function getDragons(playerId: string): Promise<RbbDragon[]> {
  return db().select().from(rbbDragons).where(eq(rbbDragons.playerId, playerId)).orderBy(rbbDragons.species);
}

export async function getDragon(playerId: string, species: number): Promise<RbbDragon | undefined> {
  const [row] = await db()
    .select()
    .from(rbbDragons)
    .where(and(eq(rbbDragons.playerId, playerId), eq(rbbDragons.species, species)))
    .limit(1);
  return row;
}

/** Takes silver only if there's enough. */
export async function spendSilver(playerId: string, amount: number): Promise<boolean> {
  if (amount <= 0) return true;
  const rows = await db()
    .update(rbbPlayers)
    .set({ silver: sql`${rbbPlayers.silver} - ${amount}` })
    .where(and(eq(rbbPlayers.id, playerId), sql`${rbbPlayers.silver} >= ${amount}`))
    .returning({ silver: rbbPlayers.silver });
  return rows.length > 0;
}

export async function addSilver(playerId: string, amount: number): Promise<void> {
  if (amount <= 0) return;
  await db()
    .update(rbbPlayers)
    .set({ silver: sql`${rbbPlayers.silver} + ${amount}` })
    .where(eq(rbbPlayers.id, playerId));
}

/** Adds XP (stopping at fully grown). Returns the new XP, or undefined if the player doesn't have that dragon. */
export async function addXp(playerId: string, species: number, amount: number): Promise<number | undefined> {
  const [row] = await db()
    .update(rbbDragons)
    .set({ xp: sql`least(${rbbDragons.xp} + ${amount}, ${MAX_XP})` })
    .where(and(eq(rbbDragons.playerId, playerId), eq(rbbDragons.species, species)))
    .returning({ xp: rbbDragons.xp });
  return row?.xp;
}

/** Free training: only if the dragon hasn't trained within `waitMs`. Returns the new XP, or undefined if it must wait. */
export async function train(playerId: string, species: number, amount: number, waitMs: number): Promise<number | undefined> {
  const since = new Date(Date.now() - waitMs);
  const [row] = await db()
    .update(rbbDragons)
    .set({ xp: sql`least(${rbbDragons.xp} + ${amount}, ${MAX_XP})`, trainedAt: new Date() })
    .where(
      and(
        eq(rbbDragons.playerId, playerId),
        eq(rbbDragons.species, species),
        or(isNull(rbbDragons.trainedAt), lte(rbbDragons.trainedAt, since)),
      ),
    )
    .returning({ xp: rbbDragons.xp });
  return row?.xp;
}

/** Hatches a new dragon. False if the player already has one of that kind. */
export async function addDragon(playerId: string, species: number): Promise<boolean> {
  const rows = await db()
    .insert(rbbDragons)
    .values({ id: crypto.randomUUID(), playerId, species })
    .onConflictDoNothing()
    .returning({ id: rbbDragons.id });
  return rows.length > 0;
}

export async function createFight(row: { id: string; fromPlayer: string; toPlayer: string; fromDragon: number }): Promise<void> {
  await db().insert(rbbFights).values(row);
}

export async function fightsSentSince(playerId: string, since: Date): Promise<number> {
  const [row] = await db()
    .select({ n: count })
    .from(rbbFights)
    .where(and(eq(rbbFights.fromPlayer, playerId), gt(rbbFights.createdAt, since)));
  return row?.n ?? 0;
}

export async function pendingBetween(fromPlayer: string, toPlayer: string): Promise<number> {
  const [row] = await db()
    .select({ n: count })
    .from(rbbFights)
    .where(and(eq(rbbFights.fromPlayer, fromPlayer), eq(rbbFights.toPlayer, toPlayer), eq(rbbFights.status, "pending")));
  return row?.n ?? 0;
}

export async function getFight(id: string): Promise<RbbFight | undefined> {
  const [row] = await db().select().from(rbbFights).where(eq(rbbFights.id, id)).limit(1);
  return row;
}

/** Finishes a pending fight; false if someone else already did (so rewards are only given once). */
export async function finishFight(id: string, toPlayer: string, set: Partial<RbbFight>): Promise<boolean> {
  const rows = await db()
    .update(rbbFights)
    .set({ ...set, resolvedAt: new Date() })
    .where(and(eq(rbbFights.id, id), eq(rbbFights.toPlayer, toPlayer), eq(rbbFights.status, "pending")))
    .returning({ id: rbbFights.id });
  return rows.length > 0;
}

/** Fights involving a player (pending ones sent to them, and the latest results), with usernames. */
export async function fightsFor(playerId: string, limit = 15): Promise<(RbbFight & { fromName: string; toName: string })[]> {
  const rows = await db()
    .select()
    .from(rbbFights)
    .where(or(eq(rbbFights.fromPlayer, playerId), eq(rbbFights.toPlayer, playerId)))
    .orderBy(desc(rbbFights.createdAt))
    .limit(limit);
  const ids = [...new Set(rows.flatMap((r) => [r.fromPlayer, r.toPlayer]))];
  const names = ids.length
    ? await db().select({ id: rbbPlayers.id, username: rbbPlayers.username }).from(rbbPlayers).where(inArray(rbbPlayers.id, ids))
    : [];
  const name = new Map(names.map((n) => [n.id, n.username]));
  return rows.map((r) => ({ ...r, fromName: name.get(r.fromPlayer) ?? "?", toName: name.get(r.toPlayer) ?? "?" }));
}
