import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { getOrCreateTeam, getRoster, paySigning, recordSeasonMatch, setSlot, spendCoins, addCoins, trainPlayer } from "@/lib/db/sports-store";
import { currentPlayer } from "@/lib/rbb-auth";
import { MAX_RATING, STAGES, TACTICS, TRAIN_GAIN, market, matchReward, opponent, playMatch, slotToReplace, trainCost, withTactic } from "@/lib/sports";
import { sportFrom, sportState, strengthOf, teamName } from "@/lib/sports-state";

export const maxDuration = 10;

type Ctx = { params: Promise<{ sport: string }> };

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("match"), tactic: z.enum(TACTICS) }),
  z.object({ action: z.literal("train"), slot: z.number().int().min(0).max(20) }),
  z.object({ action: z.literal("sign"), offer: z.number().int().min(0).max(5), version: z.number().int().min(0) }),
]);

/** One thing a player does with their team. Every number is worked out here, never in the browser. */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const sport = sportFrom((await ctx.params).sport);
  const player = await currentPlayer(req);
  const body = await parseJson(req, bodySchema);
  const team = await getOrCreateTeam(player.id, sport);
  const roster = await getRoster(team.id);
  let message = "";
  let match = null;

  if (body.action === "match") {
    const stage = team.stage;
    const opp = opponent(sport, team.season, stage);
    match = playMatch(
      sport,
      withTactic(strengthOf(sport, roster), body.tactic),
      { attack: opp.attack, defense: opp.defense },
      [teamName(team), opp.name],
      Math.floor(Math.random() * 2 ** 31),
    );
    const won = match.winner === 0;
    const coins = matchReward(stage, won);
    if (!(await recordSeasonMatch(team.id, stage, won, coins))) throw new HttpError(409, "That match already happened.");
    message = won
      ? stage === STAGES - 1
        ? `🏆 CHAMPIONS! You won the Final! +${coins} coins. Season ${team.season + 1} starts, with tougher teams!`
        : `You won ${match.score[0]}–${match.score[1]}! +${coins} coins`
      : `${opp.name} won this time. +${coins} coins for playing. Try a different tactic or upgrade your team!`;
  } else if (body.action === "train") {
    const p = roster.find((r) => r.slot === body.slot);
    if (!p) throw new HttpError(404, "No player in that spot.");
    if (p.rating >= MAX_RATING) throw new HttpError(409, `${p.name} is already as good as it gets!`);
    const cost = trainCost(p.rating);
    if (!(await spendCoins(team.id, cost))) throw new HttpError(402, `Training ${p.name} costs ${cost} coins.`);
    if (!(await trainPlayer(team.id, p.slot, p.rating, TRAIN_GAIN))) {
      await addCoins(team.id, cost);
      throw new HttpError(409, "Something changed. Try again!");
    }
    message = `${p.name} trained hard: rating ${p.rating} → ${Math.min(MAX_RATING, p.rating + TRAIN_GAIN)} 💪`;
  } else {
    if (body.version !== team.marketVersion) throw new HttpError(409, "The market changed. Have another look!");
    const offer = market(sport, team.id, team.marketVersion, team.season)[body.offer]!;
    const slot = slotToReplace(roster, offer.position);
    if (slot === undefined) throw new HttpError(400, "There's no spot for that player.");
    if (!(await paySigning(team.id, offer.price, team.marketVersion))) throw new HttpError(402, `${offer.name} costs ${offer.price} coins.`);
    const out = roster.find((r) => r.slot === slot)!;
    await setSlot(team.id, slot, offer.name, offer.rating);
    message = `✍️ You signed ${offer.name} (${offer.rating})! ${out.name} (${out.rating}) left the team.`;
  }

  return Response.json({ message, match, youAre: 0, state: await sportState(player, sport) });
});
