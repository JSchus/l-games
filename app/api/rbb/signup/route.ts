import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { createPlayer, signupsSince } from "@/lib/db/rbb-store";
import { MAX_PASSWORD, MIN_PASSWORD, USERNAME_RE } from "@/lib/dragons";
import { hashPassword, requireDb, startSession } from "@/lib/rbb-auth";

export const maxDuration = 10;

/** New accounts per hour, for everyone together (stops robots making thousands). */
const SIGNUPS_PER_HOUR = 30;

const bodySchema = z.object({
  username: z.string().regex(USERNAME_RE, "Usernames are 3–16 letters, numbers or _"),
  password: z.string().min(MIN_PASSWORD, `Passwords need at least ${MIN_PASSWORD} letters`).max(MAX_PASSWORD),
  grownUp: z.literal(true, { error: "Ask a grown-up first, then tick the box." }),
});

/** Make an account: a made-up username and a password. No email or real names. */
export const POST = handle(async (req: Request) => {
  requireDb();
  const body = await parseJson(req, bodySchema);
  if ((await signupsSince(new Date(Date.now() - 3_600_000))) >= SIGNUPS_PER_HOUR) throw new HttpError(429, "Lots of new players right now! Try again later.");
  const id = crypto.randomUUID();
  if (!(await createPlayer(id, body.username, await hashPassword(body.password)))) throw new HttpError(409, "That username is taken. Try another one!");
  return Response.json({ ok: true }, { status: 201, headers: { "Set-Cookie": await startSession(id) } });
});
