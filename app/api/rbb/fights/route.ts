import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { createFight, fightsSentSince, getDragon, getPlayer, pendingBetween, playerByUsername } from "@/lib/db/rbb-store";
import { SPECIES } from "@/lib/dragons";
import { currentPlayer } from "@/lib/rbb-auth";
import { gameState } from "@/lib/rbb-state";

export const maxDuration = 10;

/** Fight requests a player may send per day, and pending ones to the same friend at once. */
const PER_DAY = 20;
const PENDING_PER_FRIEND = 3;

const bodySchema = z.object({ to: z.string().min(1).max(32), species: z.number().int().min(0).max(SPECIES.length - 1) });

/** Send a fight request to a friend's username, with one of your dragons. */
export const POST = handle(async (req: Request) => {
  const player = await currentPlayer(req);
  const { to, species } = await parseJson(req, bodySchema);
  const friend = await playerByUsername(to);
  if (!friend) throw new HttpError(404, "No player has that username. Check the spelling!");
  if (friend.id === player.id) throw new HttpError(400, "You can't fight yourself! Battle a rival instead.");
  if (!(await getDragon(player.id, species))) throw new HttpError(404, "Pick one of your own dragons.");
  if ((await fightsSentSince(player.id, new Date(Date.now() - 86_400_000))) >= PER_DAY) throw new HttpError(429, "That's lots of fight requests today! Try again tomorrow.");
  if ((await pendingBetween(player.id, friend.id)) >= PENDING_PER_FRIEND) throw new HttpError(429, `${friend.username} already has fight requests from you waiting.`);
  await createFight({ id: crypto.randomUUID(), fromPlayer: player.id, toPlayer: friend.id, fromDragon: species });
  return Response.json({ message: `Fight request sent to ${friend.username}!`, state: await gameState((await getPlayer(player.id))!) }, { status: 201 });
});
