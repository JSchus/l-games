import { handle } from "@/lib/api";
import { currentPlayer } from "@/lib/rbb-auth";
import { sportFrom, sportState } from "@/lib/sports-state";

export const maxDuration = 10;
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ sport: string }> };

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const sport = sportFrom((await ctx.params).sport);
  return Response.json(await sportState(await currentPlayer(req), sport));
});
