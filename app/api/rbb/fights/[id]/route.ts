import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { addSilver, addXp, finishFight, getDragon, getFight, getPlayer } from "@/lib/db/rbb-store";
import { BATTLE_LOSE_XP, BATTLE_WIN_XP, FRIEND_LOSE_SILVER, FRIEND_WIN_SILVER, SPECIES, battle, levelFromXp } from "@/lib/dragons";
import { currentPlayer } from "@/lib/rbb-auth";
import { gameState } from "@/lib/rbb-state";

export const maxDuration = 10;

const bodySchema = z.object({ accept: z.boolean(), species: z.number().int().min(0).max(SPECIES.length - 1).optional() });

/** Accept (with one of your dragons) or decline a fight request sent to you. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const player = await currentPlayer(req);
  const { id } = await ctx.params;
  const body = await parseJson(req, bodySchema);
  const fight = await getFight(id);
  if (!fight || fight.toPlayer !== player.id || fight.status !== "pending") throw new HttpError(404, "That fight request is gone.");

  if (!body.accept) {
    await finishFight(id, player.id, { status: "declined" });
    return Response.json({ message: "Fight request declined.", battle: null, state: await gameState(player) });
  }

  if (body.species === undefined) throw new HttpError(400, "Pick one of your dragons to fight with.");
  const [mine, theirs, challenger] = await Promise.all([
    getDragon(player.id, body.species),
    getDragon(fight.fromPlayer, fight.fromDragon),
    getPlayer(fight.fromPlayer),
  ]);
  if (!mine) throw new HttpError(404, "Pick one of your own dragons.");
  if (!theirs || !challenger) throw new HttpError(404, "That fight request is gone.");

  const result = battle(
    { species: fight.fromDragon, level: levelFromXp(theirs.xp), owner: challenger.username },
    { species: body.species, level: levelFromXp(mine.xp), owner: player.username },
    Math.floor(Math.random() * 2 ** 31),
  );
  const winnerId = result.winner === 0 ? challenger.id : player.id;
  if (!(await finishFight(id, player.id, { status: "done", toDragon: body.species, result, winner: winnerId }))) throw new HttpError(409, "That fight already happened.");

  const loserId = winnerId === player.id ? challenger.id : player.id;
  const winnerSpecies = winnerId === player.id ? body.species : fight.fromDragon;
  const loserSpecies = winnerId === player.id ? fight.fromDragon : body.species;
  await Promise.all([
    addSilver(winnerId, FRIEND_WIN_SILVER),
    addSilver(loserId, FRIEND_LOSE_SILVER),
    addXp(winnerId, winnerSpecies, BATTLE_WIN_XP),
    addXp(loserId, loserSpecies, BATTLE_LOSE_XP),
  ]);
  const won = winnerId === player.id;
  return Response.json({
    message: won ? `You won! +${FRIEND_WIN_SILVER} silver dollars` : `${challenger.username} won this time. +${FRIEND_LOSE_SILVER} silver dollars for a good fight!`,
    battle: result,
    youAre: 1,
    state: await gameState((await getPlayer(player.id))!),
  });
});
