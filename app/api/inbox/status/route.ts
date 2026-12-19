import { z } from "zod";
import { HttpError, handle, parseJson } from "@/lib/api";
import { STATUSES, cookieFrom, setStatus, validSession } from "@/lib/inbox";

export const maxDuration = 10;

const bodySchema = z.object({ type: z.enum(["idea", "update"]), id: z.string().uuid(), status: z.enum(STATUSES) });

/** Mark an idea or update as new, planned, built or skipped. */
export const POST = handle(async (req: Request) => {
  if (!validSession(cookieFrom(req))) throw new HttpError(401, "Please unlock the inbox.");
  const { type, id, status } = await parseJson(req, bodySchema);
  if (!(await setStatus(type, id, status))) throw new HttpError(404, "Not found.");
  return Response.json({ ok: true });
});
