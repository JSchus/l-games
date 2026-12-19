import "server-only";
import { HttpError } from "@/lib/api";
import { challengesFor, getOrCreateTeam, getRoster } from "@/lib/db/sports-store";
import type { RbbPlayer, SportPlayer, SportTeam } from "@/lib/db/schema";
import {
  MAX_RATING,
  SPORTS,
  STAGES,
  TACTICS,
  isSport,
  market,
  matchReward,
  opponent,
  overall,
  sideRating,
  slotToReplace,
  stageName,
  trainCost,
  type Roster,
  type SportId,
  type Strength,
} from "@/lib/sports";

export function sportFrom(param: string): SportId {
  if (!isSport(param)) throw new HttpError(404, "No such game.");
  return param;
}

export const strengthOf = (sport: SportId, roster: Roster): Strength => ({
  attack: sideRating(sport, roster, "attack"),
  defense: sideRating(sport, roster, "defense"),
});

export const teamName = (t: SportTeam) => `${t.city} ${t.mascot}`;

/** What anyone may see of a team: name, record and players (no coins). */
export function publicTeam(sport: SportId, team: SportTeam, roster: SportPlayer[], owner: string) {
  const slots = SPORTS[sport].slots;
  return {
    owner,
    name: teamName(team),
    rating: overall(sport, roster),
    wins: team.wins,
    losses: team.losses,
    trophies: team.trophies,
    season: team.season,
    players: roster.map((p) => ({ slot: p.slot, position: p.position, label: slots[p.slot]?.label ?? p.position, name: p.name, rating: p.rating })),
  };
}

/** Everything the game screen needs, worked out on the server. */
export async function sportState(player: RbbPlayer, sport: SportId) {
  const team = await getOrCreateTeam(player.id, sport);
  const [roster, challenges] = await Promise.all([getRoster(team.id), challengesFor(player.id, sport)]);
  const offers = market(sport, team.id, team.marketVersion, team.season).map((o, i) => {
    const slot = slotToReplace(roster, o.position);
    const out = roster.find((p) => p.slot === slot);
    return { ...o, index: i, replaces: out ? { name: out.name, rating: out.rating } : null };
  });
  return {
    sport: { id: sport, name: SPORTS[sport].name, emoji: SPORTS[sport].emoji },
    username: player.username,
    coins: team.coins,
    marketVersion: team.marketVersion,
    team: {
      ...publicTeam(sport, team, roster, player.username),
      players: publicTeam(sport, team, roster, player.username).players.map((p) => ({
        ...p,
        trainCost: p.rating >= MAX_RATING ? null : trainCost(p.rating),
      })),
      attack: Math.round(strengthOf(sport, roster).attack),
      defense: Math.round(strengthOf(sport, roster).defense),
    },
    tactics: TACTICS,
    season: {
      number: team.season,
      stage: team.stage,
      matches: Array.from({ length: STAGES }, (_, s) => {
        const o = opponent(sport, team.season, s);
        return { stage: s, title: stageName(s), opponent: o.name, rating: o.rating, done: s < team.stage, next: s === team.stage, reward: matchReward(s, true) };
      }),
    },
    offers,
    incoming: challenges
      .filter((c) => c.status === "pending" && c.toPlayer === player.id)
      .map((c) => ({ id: c.id, from: c.fromName })),
    outgoing: challenges.filter((c) => c.status === "pending" && c.fromPlayer === player.id).map((c) => ({ id: c.id, to: c.toName })),
    history: challenges
      .filter((c) => c.status !== "pending")
      .slice(0, 8)
      .map((c) => {
        const mine = c.fromPlayer === player.id;
        return { id: c.id, opponent: mine ? c.toName : c.fromName, status: c.status, youWon: c.status === "done" ? c.winner === player.id : null, match: c.result, youAre: mine ? 0 : 1 };
      }),
  };
}
