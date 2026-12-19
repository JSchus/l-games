import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { addFriendResult, finishChallenge, findTeam, getChallenge, getOrCreateTeam, getRoster } from "@/lib/db/sports-store";
import { getPlayer } from "@/lib/db/rbb-store";
import { currentPlayer } from "@/lib/rbb-auth";
import { FRIEND_LOSE_COINS, FRIEND_WIN_COINS, TACTICS, playMatch, withTactic, type Tactic } from "@/lib/sports";
import { sportFrom, sportState, strengthOf, teamName } from "@/lib/sports-state";

export const maxDuration = 10;

type Ctx = { params: Promise<{ sport: string; id: string }> };
const bodySchema = z.object({ accept: z.boolean(), tactic: z.enum(TACTICS).optional() });

/** Accept (choosing your tactic) or decline a challenge sent to you. */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { sport: param, id } = await ctx.params;
  const sport = sportFrom(param);
  const player = await currentPlayer(req);
  const body = await parseJson(req, bodySchema);
  const ch = await getChallenge(id);
  if (!ch || ch.sport !== sport || ch.toPlayer !== player.id || ch.status !== "pending") throw new HttpError(404, "That challenge is gone.");

  if (!body.accept) {
    await finishChallenge(id, player.id, { status: "declined" });
    return Response.json({ message: "Challenge declined.", match: null, state: await sportState(player, sport) });
  }
  if (!body.tactic) throw new HttpError(400, "Pick a tactic first.");

  const [challenger, theirTeam, myTeam] = await Promise.all([getPlayer(ch.fromPlayer), findTeam(ch.fromPlayer, sport), getOrCreateTeam(player.id, sport)]);
  if (!challenger || !theirTeam) throw new HttpError(404, "That challenge is gone.");
  const [theirRoster, myRoster] = await Promise.all([getRoster(theirTeam.id), getRoster(myTeam.id)]);
  const match = playMatch(
    sport,
    withTactic(strengthOf(sport, theirRoster), ch.fromTactic as Tactic),
    withTactic(strengthOf(sport, myRoster), body.tactic),
    [teamName(theirTeam), teamName(myTeam)],
    Math.floor(Math.random() * 2 ** 31),
  );
  const winnerId = match.winner === 0 ? challenger.id : player.id;
  if (!(await finishChallenge(id, player.id, { status: "done", result: match, winner: winnerId }))) throw new HttpError(409, "That match already happened.");
  const won = winnerId === player.id;
  await Promise.all([
    addFriendResult(myTeam.id, won, won ? FRIEND_WIN_COINS : FRIEND_LOSE_COINS),
    addFriendResult(theirTeam.id, !won, won ? FRIEND_LOSE_COINS : FRIEND_WIN_COINS),
  ]);
  return Response.json({
    message: won ? `You beat ${challenger.username}! +${FRIEND_WIN_COINS} coins` : `${challenger.username} won this time. +${FRIEND_LOSE_COINS} coins for a good game!`,
    match,
    youAre: 1,
    state: await sportState(player, sport),
  });
});
