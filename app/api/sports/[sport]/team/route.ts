import { HttpError, handle } from "@/lib/api";
import { findTeam, getRoster } from "@/lib/db/sports-store";
import { playerByUsername } from "@/lib/db/rbb-store";
import { currentPlayer } from "@/lib/rbb-auth";
import { publicTeam, sportFrom } from "@/lib/sports-state";

export const maxDuration = 10;
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ sport: string }> };

/** See a friend's team (name, record and players; never their coins). Signed-in players only. */
export const GET = handle(async (req: Request, ctx: Ctx) => {
  const sport = sportFrom((await ctx.params).sport);
  await currentPlayer(req);
  const username = new URL(req.url).searchParams.get("u")?.trim() ?? "";
  if (!username || username.length > 32) throw new HttpError(400, "Type a username.");
  const friend = await playerByUsername(username);
  if (!friend) throw new HttpError(404, "No player has that username. Check the spelling!");
  const team = await findTeam(friend.id, sport);
  if (!team) throw new HttpError(404, `${friend.username} hasn't started a team in this game yet.`);
  return Response.json(publicTeam(sport, team, await getRoster(team.id), friend.username));
});
