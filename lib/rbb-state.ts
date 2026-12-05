import "server-only";
import { fightsFor, getDragons } from "@/lib/db/rbb-store";
import type { RbbPlayer } from "@/lib/db/schema";
import {
  FRUIT_PRICE,
  FRUIT_XP,
  MAX_LEVEL,
  SPECIES,
  TRAIN_XP,
  eggPrice,
  isGrown,
  isMaster,
  levelFromXp,
  rivalReward,
  stage,
  unlockedWorlds,
  xpForNext,
  xpToReach,
} from "@/lib/dragons";

/** Seconds a dragon waits between free trainings. */
export const TRAIN_WAIT_MS = 30_000;

/** Everything the game screen needs, worked out on the server. */
export async function gameState(player: RbbPlayer) {
  const [dragons, fights] = await Promise.all([getDragons(player.id), fightsFor(player.id)]);
  const worlds = unlockedWorlds(dragons);
  const owned = new Map(dragons.map((d) => [d.species, d]));
  return {
    username: player.username,
    silver: player.silver,
    worlds,
    master: isMaster(dragons),
    prices: { fruit: FRUIT_PRICE, fruitXp: FRUIT_XP, trainXp: TRAIN_XP, trainWaitSeconds: TRAIN_WAIT_MS / 1000 },
    species: SPECIES.map((s) => {
      const d = owned.get(s.id);
      const level = d ? levelFromXp(d.xp) : 0;
      return {
        ...s,
        open: s.id < worlds,
        eggPrice: eggPrice(s.id),
        rivalReward: rivalReward(s.id),
        dragon: d
          ? {
              xp: d.xp,
              level,
              stage: stage(d.xp),
              grown: isGrown(d.xp),
              xpIntoLevel: level >= MAX_LEVEL ? 0 : d.xp - xpToReach(level),
              xpForNext: level >= MAX_LEVEL ? 0 : xpForNext(level),
              trainReadyIn: d.trainedAt ? Math.max(0, Math.ceil((d.trainedAt.getTime() + TRAIN_WAIT_MS - Date.now()) / 1000)) : 0,
            }
          : null,
      };
    }),
    incoming: fights
      .filter((f) => f.status === "pending" && f.toPlayer === player.id)
      .map((f) => ({ id: f.id, from: f.fromName, species: f.fromDragon })),
    outgoing: fights
      .filter((f) => f.status === "pending" && f.fromPlayer === player.id)
      .map((f) => ({ id: f.id, to: f.toName, species: f.fromDragon })),
    history: fights
      .filter((f) => f.status !== "pending")
      .slice(0, 8)
      .map((f) => {
        const mine = f.fromPlayer === player.id;
        return {
          id: f.id,
          opponent: mine ? f.toName : f.fromName,
          status: f.status,
          youWon: f.status === "done" ? f.winner === player.id : null,
          battle: f.status === "done" ? f.result : null,
          youAre: mine ? 0 : 1,
        };
      }),
  };
}
