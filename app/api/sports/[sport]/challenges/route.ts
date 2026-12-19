import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { challengesSentSince, createChallenge, findTeam, getOrCreateTeam, pendingChallengesBetween } from "@/lib/db/sports-store";
import { playerByUsername } from "@/lib/db/rbb-store";
import { currentPlayer } from "@/lib/rbb-auth";
import { TACTICS } from "@/lib/sports";
import { sportFrom, sportState } from "@/lib/sports-state";

export const maxDuration = 10;

/** Challenges a player may send per day, and pending ones to the same friend at once. */
const PER_DAY = 20;
const PENDING_PER_FRIEND = 3;

type Ctx = { params: Promise<{ sport: string }> };
const bodySchema = z.object({ to: z.string().min(1).max(32), tactic: z.enum(TACTICS) });

/** Challenge a friend (by username) to a match. */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const sport = sportFrom((await ctx.params).sport);
  const player = await currentPlayer(req);
  const { to, tactic } = await parseJson(req, bodySchema);
  const friend = await playerByUsername(to);
  if (!friend) throw new HttpError(404, "No player has that username. Check the spelling!");
  if (friend.id === player.id) throw new HttpError(400, "You can't challenge yourself! Play your season instead.");
  if (!(await findTeam(friend.id, sport))) throw new HttpError(404, `${friend.username} hasn't started a team in this game yet.`);
  await getOrCreateTeam(player.id, sport);
  if ((await challengesSentSince(player.id, new Date(Date.now() - 86_400_000))) >= PER_DAY) throw new HttpError(429, "That's lots of challenges today! Try again tomorrow.");
  if ((await pendingChallengesBetween(sport, player.id, friend.id)) >= PENDING_PER_FRIEND) throw new HttpError(429, `${friend.username} already has challenges from you waiting.`);
  await createChallenge({ id: crypto.randomUUID(), sport, fromPlayer: player.id, toPlayer: friend.id, fromTactic: tactic });
  return Response.json({ message: `Challenge sent to ${friend.username}!`, state: await sportState(player, sport) }, { status: 201 });
});
