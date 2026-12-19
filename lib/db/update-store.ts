import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "./index";
import { gameUpdates, type GameUpdate } from "./schema";

export type NewUpdate = Omit<GameUpdate, "emailed" | "status" | "createdAt">;

/** Where update requests are logged: the database once DATABASE_URL is set, else this server's memory (counts only). */
export interface UpdateLog {
  readonly saves: boolean;
  add(row: NewUpdate): Promise<void>;
  markEmailed(id: string): Promise<void>;
  /** Requests since `since`, from one device or (without a device) from everyone. */
  count(since: Date, device?: string): Promise<number>;
}

export const dbUpdateLog: UpdateLog = {
  saves: true,
  async add(row) {
    await db().insert(gameUpdates).values(row);
  },
  async markEmailed(id) {
    await db().update(gameUpdates).set({ emailed: true }).where(eq(gameUpdates.id, id));
  },
  async count(since, device) {
    const recent = gt(gameUpdates.createdAt, since);
    const [row] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(gameUpdates)
      .where(device ? and(recent, eq(gameUpdates.deviceId, device)) : recent);
    return row?.n ?? 0;
  },
};

/** Without a database: nothing is stored, but the flood limits still work per server instance. */
export function memoryUpdateLog(): UpdateLog {
  const seen: { device: string; at: number }[] = [];
  return {
    saves: false,
    async add(row) {
      seen.push({ device: row.deviceId, at: Date.now() });
      if (seen.length > 500) seen.splice(0, seen.length - 500);
    },
    async markEmailed() {},
    async count(since, device) {
      return seen.filter((s) => s.at > since.getTime() && (!device || s.device === device)).length;
    },
  };
}
