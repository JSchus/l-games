import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { addLoginFail, loginFailsSince, playerByUsername } from "@/lib/db/rbb-store";
import { MAX_PASSWORD } from "@/lib/dragons";
import { checkPassword, requireDb, startSession } from "@/lib/rbb-auth";

export const maxDuration = 10;

/** Wrong passwords allowed per username in 15 minutes. */
const FAILS_ALLOWED = 10;

const bodySchema = z.object({ username: z.string().min(1).max(32), password: z.string().min(1).max(MAX_PASSWORD) });

export const POST = handle(async (req: Request) => {
  requireDb();
  const { username, password } = await parseJson(req, bodySchema);
  if ((await loginFailsSince(username, new Date(Date.now() - 15 * 60_000))) >= FAILS_ALLOWED)
    throw new HttpError(429, "Too many wrong tries. Wait 15 minutes, then try again.");
  const player = await playerByUsername(username);
  if (!player || !(await checkPassword(password, player.passwordHash))) {
    await addLoginFail(username);
    throw new HttpError(401, "That username and password don't match.");
  }
  return Response.json({ ok: true }, { headers: { "Set-Cookie": await startSession(player.id) } });
});
