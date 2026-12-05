import { handle } from "@/lib/api";
import { currentPlayer } from "@/lib/rbb-auth";
import { gameState } from "@/lib/rbb-state";

export const maxDuration = 10;
export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => Response.json(await gameState(await currentPlayer(req))));
