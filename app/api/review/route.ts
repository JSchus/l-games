import { desc } from "drizzle-orm";
import { handle } from "@/lib/api";
import { db } from "@/lib/db";
import { gameIdeas, gameUpdates } from "@/lib/db/schema";

export const maxDuration = 10;
export const dynamic = "force-dynamic";

/**
 * Temporary, read-only: the latest ideas and update requests, for building them.
 * Only answers on Vercel preview deployments (behind Vercel sign-in); never on the live site.
 */
export const GET = handle(async () => {
  if (process.env.VERCEL_ENV !== "preview") return new Response("Not found", { status: 404 });
  const [updates, ideas] = await Promise.all([
    db().select().from(gameUpdates).orderBy(desc(gameUpdates.createdAt)).limit(100),
    db().select().from(gameIdeas).orderBy(desc(gameIdeas.createdAt)).limit(50),
  ]);
  const strip = <T extends { deviceId: string }>(rows: T[]) => rows.map(({ deviceId, ...r }) => ({ ...r, device: deviceId.slice(0, 8) }));
  return Response.json({ updates: strip(updates), ideas: strip(ideas) });
});
