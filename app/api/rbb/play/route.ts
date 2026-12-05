import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { addDragon, addSilver, addXp, getDragon, getDragons, getPlayer, spendSilver, train } from "@/lib/db/rbb-store";
import {
  BATTLE_LOSE_XP,
  BATTLE_WIN_XP,
  FRUIT_PRICE,
  FRUIT_XP,
  SPECIES,
  TRAIN_XP,
  battle,
  eggPrice,
  isGrown,
  levelFromXp,
  rivalFor,
  rivalReward,
  unlockedWorlds,
} from "@/lib/dragons";
import { currentPlayer } from "@/lib/rbb-auth";
import { TRAIN_WAIT_MS, gameState } from "@/lib/rbb-state";

export const maxDuration = 10;

const bodySchema = z.object({
  action: z.enum(["train", "fruit", "egg", "rival"]),
  species: z.number().int().min(0).max(SPECIES.length - 1),
});

/** One thing a player does with a dragon. Every number is worked out here, never in the browser. */
export const POST = handle(async (req: Request) => {
  const player = await currentPlayer(req);
  const { action, species } = await parseJson(req, bodySchema);
  const name = SPECIES[species]!.name;
  let message = "";
  let fight: ReturnType<typeof battle> | undefined;

  if (action === "egg") {
    const dragons = await getDragons(player.id);
    if (species >= unlockedWorlds(dragons)) throw new HttpError(403, "Fully grow the dragon from the world before first!");
    if (dragons.some((d) => d.species === species)) throw new HttpError(409, `You already have a ${name}.`);
    const price = eggPrice(species);
    if (!(await spendSilver(player.id, price))) throw new HttpError(402, `A ${name} egg costs ${price} silver dollars.`);
    if (!(await addDragon(player.id, species))) {
      await addSilver(player.id, price);
      throw new HttpError(409, `You already have a ${name}.`);
    }
    message = `You got a ${name} egg! 🥚`;
  } else {
    const dragon = await getDragon(player.id, species);
    if (!dragon) throw new HttpError(404, `You don't have a ${name} yet.`);
    if (action === "train") {
      if (isGrown(dragon.xp)) throw new HttpError(409, `${name} is fully grown!`);
      if ((await train(player.id, species, TRAIN_XP, TRAIN_WAIT_MS)) === undefined) throw new HttpError(429, `${name} needs a short rest before training again.`);
      message = `${name} trained: +${TRAIN_XP} XP`;
    } else if (action === "fruit") {
      if (isGrown(dragon.xp)) throw new HttpError(409, `${name} is fully grown!`);
      if (!(await spendSilver(player.id, FRUIT_PRICE))) throw new HttpError(402, `Dragon fruit costs ${FRUIT_PRICE} silver dollars.`);
      await addXp(player.id, species, FRUIT_XP);
      message = `${name} ate dragon fruit: +${FRUIT_XP} XP 🐉`;
    } else {
      const level = levelFromXp(dragon.xp);
      const seed = Math.floor(Math.random() * 2 ** 31);
      const rival = rivalFor(species, level, seed);
      fight = battle({ species, level, owner: player.username }, rival, seed);
      const won = fight.winner === 0;
      await addXp(player.id, species, won ? BATTLE_WIN_XP : BATTLE_LOSE_XP);
      if (won) await addSilver(player.id, rivalReward(species));
      message = won
        ? `You beat the ${rival.owner}! +${rivalReward(species)} silver dollars, +${BATTLE_WIN_XP} XP`
        : `The ${rival.owner} won this time. +${BATTLE_LOSE_XP} XP for trying!`;
    }
  }

  const fresh = (await getPlayer(player.id))!;
  return Response.json({ message, battle: fight ?? null, state: await gameState(fresh) });
});
