import "server-only";
import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { MAX_RATING, START_COINS, STAGES, hash, starterRoster, starterTeamName, type SportId } from "@/lib/sports";
import { db } from "./index";
import { rbbPlayers, sportChallenges, sportPlayers, sportTeams, type SportChallenge, type SportPlayer, type SportTeam } from "./schema";

/**
 * Goal Rush and Gridiron Legends data. Coins, ratings and season progress
 * change in single SQL updates with conditions, so double taps can't spend
 * twice or skip a match.
 */

const count = sql<number>`count(*)::int`;

export async function findTeam(playerId: string, sport: SportId): Promise<SportTeam | undefined> {
  const [row] = await db()
    .select()
    .from(sportTeams)
    .where(and(eq(sportTeams.playerId, playerId), eq(sportTeams.sport, sport)))
    .limit(1);
  return row;
}

/** The player's team in a sport, made (with a starter roster) the first time. */
export async function getOrCreateTeam(playerId: string, sport: SportId): Promise<SportTeam> {
  const found = await findTeam(playerId, sport);
  if (found) return found;
  const id = crypto.randomUUID();
  const seed = hash(`${playerId}:${sport}`);
  const created = await db()
    .insert(sportTeams)
    .values({ id, playerId, sport, ...starterTeamName(seed), coins: START_COINS })
    .onConflictDoNothing()
    .returning({ id: sportTeams.id });
  if (created.length)
    await db()
      .insert(sportPlayers)
      .values(starterRoster(sport, seed).map((p) => ({ id: crypto.randomUUID(), teamId: id, ...p })));
  return (await findTeam(playerId, sport))!;
}

export async function getRoster(teamId: string): Promise<SportPlayer[]> {
  return db().select().from(sportPlayers).where(eq(sportPlayers.teamId, teamId)).orderBy(sportPlayers.slot);
}

export async function getTeam(teamId: string): Promise<SportTeam | undefined> {
  const [row] = await db().select().from(sportTeams).where(eq(sportTeams.id, teamId)).limit(1);
  return row;
}

/** Takes coins only if there are enough. */
export async function spendCoins(teamId: string, amount: number): Promise<boolean> {
  const rows = await db()
    .update(sportTeams)
    .set({ coins: sql`${sportTeams.coins} - ${amount}` })
    .where(and(eq(sportTeams.id, teamId), sql`${sportTeams.coins} >= ${amount}`))
    .returning({ id: sportTeams.id });
  return rows.length > 0;
}

export async function addCoins(teamId: string, amount: number): Promise<void> {
  if (amount <= 0) return;
  await db()
    .update(sportTeams)
    .set({ coins: sql`${sportTeams.coins} + ${amount}` })
    .where(eq(sportTeams.id, teamId));
}

/** Training: only if the player still has the rating the price was worked out from. */
export async function trainPlayer(teamId: string, slot: number, fromRating: number, gain: number): Promise<boolean> {
  const rows = await db()
    .update(sportPlayers)
    .set({ rating: sql`least(${sportPlayers.rating} + ${gain}, ${MAX_RATING})` })
    .where(and(eq(sportPlayers.teamId, teamId), eq(sportPlayers.slot, slot), eq(sportPlayers.rating, fromRating)))
    .returning({ id: sportPlayers.id });
  return rows.length > 0;
}

/** Pays for a signing and refreshes the market in one step; false if the coins or the market changed. */
export async function paySigning(teamId: string, price: number, marketVersion: number): Promise<boolean> {
  const rows = await db()
    .update(sportTeams)
    .set({ coins: sql`${sportTeams.coins} - ${price}`, marketVersion: sql`${sportTeams.marketVersion} + 1` })
    .where(and(eq(sportTeams.id, teamId), eq(sportTeams.marketVersion, marketVersion), sql`${sportTeams.coins} >= ${price}`))
    .returning({ id: sportTeams.id });
  return rows.length > 0;
}

export async function setSlot(teamId: string, slot: number, name: string, rating: number): Promise<void> {
  await db()
    .update(sportPlayers)
    .set({ name, rating })
    .where(and(eq(sportPlayers.teamId, teamId), eq(sportPlayers.slot, slot)));
}

/**
 * Records a season match. A win moves to the next match (or, after the Final,
 * a trophy and a new, harder season). Only counts if the team was still on
 * `stage`, so the same match can't be counted twice.
 */
export async function recordSeasonMatch(teamId: string, stage: number, won: boolean, coins: number): Promise<boolean> {
  const final = stage === STAGES - 1;
  const set = won
    ? final
      ? { stage: 0, season: sql`${sportTeams.season} + 1`, trophies: sql`${sportTeams.trophies} + 1`, wins: sql`${sportTeams.wins} + 1` }
      : { stage: stage + 1, wins: sql`${sportTeams.wins} + 1` }
    : { losses: sql`${sportTeams.losses} + 1` };
  const rows = await db()
    .update(sportTeams)
    .set({ ...set, coins: sql`${sportTeams.coins} + ${coins}` })
    .where(and(eq(sportTeams.id, teamId), eq(sportTeams.stage, stage)))
    .returning({ id: sportTeams.id });
  return rows.length > 0;
}

export async function addFriendResult(teamId: string, won: boolean, coins: number): Promise<void> {
  await db()
    .update(sportTeams)
    .set({ coins: sql`${sportTeams.coins} + ${coins}`, ...(won ? { wins: sql`${sportTeams.wins} + 1` } : { losses: sql`${sportTeams.losses} + 1` }) })
    .where(eq(sportTeams.id, teamId));
}

export async function createChallenge(row: { id: string; sport: SportId; fromPlayer: string; toPlayer: string; fromTactic: string }): Promise<void> {
  await db().insert(sportChallenges).values(row);
}

export async function challengesSentSince(playerId: string, since: Date): Promise<number> {
  const [row] = await db()
    .select({ n: count })
    .from(sportChallenges)
    .where(and(eq(sportChallenges.fromPlayer, playerId), gt(sportChallenges.createdAt, since)));
  return row?.n ?? 0;
}

export async function pendingChallengesBetween(sport: SportId, fromPlayer: string, toPlayer: string): Promise<number> {
  const [row] = await db()
    .select({ n: count })
    .from(sportChallenges)
    .where(
      and(
        eq(sportChallenges.sport, sport),
        eq(sportChallenges.fromPlayer, fromPlayer),
        eq(sportChallenges.toPlayer, toPlayer),
        eq(sportChallenges.status, "pending"),
      ),
    );
  return row?.n ?? 0;
}

export async function getChallenge(id: string): Promise<SportChallenge | undefined> {
  const [row] = await db().select().from(sportChallenges).where(eq(sportChallenges.id, id)).limit(1);
  return row;
}

/** Finishes a pending challenge; false if it was already answered (so rewards are only given once). */
export async function finishChallenge(id: string, toPlayer: string, set: Partial<SportChallenge>): Promise<boolean> {
  const rows = await db()
    .update(sportChallenges)
    .set({ ...set, resolvedAt: new Date() })
    .where(and(eq(sportChallenges.id, id), eq(sportChallenges.toPlayer, toPlayer), eq(sportChallenges.status, "pending")))
    .returning({ id: sportChallenges.id });
  return rows.length > 0;
}

/** A player's recent challenges in a sport, with usernames. */
export async function challengesFor(playerId: string, sport: SportId, limit = 15): Promise<(SportChallenge & { fromName: string; toName: string })[]> {
  const rows = await db()
    .select()
    .from(sportChallenges)
    .where(and(eq(sportChallenges.sport, sport), or(eq(sportChallenges.fromPlayer, playerId), eq(sportChallenges.toPlayer, playerId))))
    .orderBy(desc(sportChallenges.createdAt))
    .limit(limit);
  const ids = [...new Set(rows.flatMap((r) => [r.fromPlayer, r.toPlayer]))];
  const names = ids.length
    ? await db().select({ id: rbbPlayers.id, username: rbbPlayers.username }).from(rbbPlayers).where(inArray(rbbPlayers.id, ids))
    : [];
  const name = new Map(names.map((n) => [n.id, n.username]));
  return rows.map((r) => ({ ...r, fromName: name.get(r.fromPlayer) ?? "?", toName: name.get(r.toPlayer) ?? "?" }));
}
