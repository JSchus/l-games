import { HttpError, handle } from "@/lib/api";
import { cookieFrom, inboxItems, validSession } from "@/lib/inbox";
import { requireDb } from "@/lib/rbb-auth";

export const maxDuration = 10;
export const dynamic = "force-dynamic";

/**
 * The inbox as JSON. Opens with the inbox cookie, or on a Vercel preview
 * deployment (those are behind Vercel sign-in), so a Claude session can read
 * submissions through a preview without the password.
 */
export const GET = handle(async (req: Request) => {
  requireDb();
  if (!validSession(cookieFrom(req)) && process.env.VERCEL_ENV !== "preview") throw new HttpError(401, "Please unlock the inbox.");
  return Response.json(await inboxItems());
});
