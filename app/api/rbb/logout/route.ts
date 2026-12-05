import { handle } from "@/lib/api";
import { endSession, requireDb } from "@/lib/rbb-auth";

export const maxDuration = 10;

export const POST = handle(async (req: Request) => {
  requireDb();
  return Response.json({ ok: true }, { headers: { "Set-Cookie": await endSession(req) } });
});
