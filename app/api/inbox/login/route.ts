import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { addLoginFail, loginFailsSince } from "@/lib/db/rbb-store";
import { checkPassword, inboxReady, sessionCookie } from "@/lib/inbox";

export const maxDuration = 10;

/** Wrong inbox passwords allowed in 15 minutes (counted with the game sign-in fails, under a key no username can have). */
const FAILS_ALLOWED = 10;
const FAIL_KEY = "~inbox";

const bodySchema = z.object({ password: z.string().min(1).max(200) });

export const POST = handle(async (req: Request) => {
  if (!inboxReady()) throw new HttpError(503, "The inbox isn't set up yet.");
  const { password } = await parseJson(req, bodySchema);
  if ((await loginFailsSince(FAIL_KEY, new Date(Date.now() - 15 * 60_000))) >= FAILS_ALLOWED)
    throw new HttpError(429, "Too many wrong tries. Wait 15 minutes, then try again.");
  if (!checkPassword(password)) {
    await addLoginFail(FAIL_KEY);
    throw new HttpError(401, "That's not the inbox password.");
  }
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie() } });
});
