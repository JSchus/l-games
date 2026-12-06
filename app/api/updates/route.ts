import { HttpError, handle, parseJson } from "@/lib/api";
import { dbUpdateLog, memoryUpdateLog, type UpdateLog } from "@/lib/db/update-store";
import { env } from "@/lib/env";
import { getMailer } from "@/lib/mailer";
import { updateEmail } from "@/lib/update-email";
import { updateSchema } from "@/lib/update-schema";
import { UPDATES_ALL_PER_HOUR, UPDATES_PER_DEVICE_PER_HOUR } from "@/lib/updates";

export const maxDuration = 10;

let memory: UpdateLog | undefined;
function updateLog(): UpdateLog {
  if (env().DATABASE_URL) return dbUpdateLog;
  return (memory ??= memoryUpdateLog());
}

/** Is the update box open? (The page asks before showing the form.) */
export const GET = handle(async () => Response.json({ open: !!env().DATABASE_URL || !!getMailer() }));

/** A player asks for a change to an existing game: it's logged, then emailed to the reviewers. */
export const POST = handle(async (req: Request) => {
  const mailer = getMailer();
  const log = updateLog();
  if (!mailer && !log.saves) throw new HttpError(503, "The update box opens soon!");
  const u = await parseJson(req, updateSchema);
  // Robots fill in the hidden field; pretend it worked and drop it.
  if (u.website) return Response.json({ ok: true }, { status: 201 });

  const hourAgo = new Date(Date.now() - 3_600_000);
  if ((await log.count(hourAgo, u.device)) >= UPDATES_PER_DEVICE_PER_HOUR) throw new HttpError(429, "You've sent lots of updates! Try again in an hour.");
  if ((await log.count(hourAgo)) >= UPDATES_ALL_PER_HOUR) throw new HttpError(429, "The update box is very full right now. Try again later.");

  const id = crypto.randomUUID();
  await log.add({ id, game: u.game, kind: u.kind, directions: u.directions, deviceId: u.device });
  console.log(`[updates] new update ${id} (${u.game}, ${u.kind})`);

  let emailed = false;
  if (mailer) {
    try {
      await mailer.send({ to: env().IDEAS_EMAIL_TO, ...updateEmail(id, u) });
      emailed = true;
      await log.markEmailed(id);
    } catch (err) {
      console.error(`[updates] email for ${id} failed:`, err);
    }
  }
  if (!emailed && !log.saves) throw new HttpError(502, "Sorry, it didn't send. Please try again.");
  return Response.json({ ok: true }, { status: 201 });
});
