/** The game-idea log against Postgres. Skipped without TEST_DATABASE_URL. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("game ideas SQL (Postgres)", async () => {
  process.env.DATABASE_URL = url;
  const { db } = await import("@/lib/db");
  const { gameIdeas } = await import("@/lib/db/schema");
  const { dbIdeaLog } = await import("@/lib/db/idea-store");
  const { eq } = await import("drizzle-orm");
  const device = randomUUID();
  const ids = [randomUUID(), randomUUID()];

  afterAll(async () => {
    await db().delete(gameIdeas).where(eq(gameIdeas.deviceId, device));
  });

  it("stores ideas, marks them emailed and counts them per device", async () => {
    const hourAgo = new Date(Date.now() - 3_600_000);
    const before = await dbIdeaLog.count(hourAgo);
    for (const id of ids) {
      await dbIdeaLog.add({ id, kind: "racing", goal: "finish", challenge: "timer", reward: "coins", title: "", description: "A test idea from the test suite.", deviceId: device });
    }
    await dbIdeaLog.markEmailed(ids[0]!);
    const rows = await db().select().from(gameIdeas).where(eq(gameIdeas.deviceId, device));
    expect(rows.map((r) => [r.id, r.emailed]).sort()).toEqual(
      [
        [ids[0], true],
        [ids[1], false],
      ].sort(),
    );
    expect(await dbIdeaLog.count(hourAgo, device)).toBe(2);
    expect(await dbIdeaLog.count(hourAgo)).toBeGreaterThanOrEqual(before + 2);
    expect(await dbIdeaLog.count(new Date(Date.now() + 60_000), device)).toBe(0);
  });
});

describe.skipIf(!url)("game update requests SQL (Postgres)", async () => {
  process.env.DATABASE_URL = url;
  const { db } = await import("@/lib/db");
  const { gameUpdates } = await import("@/lib/db/schema");
  const { dbUpdateLog } = await import("@/lib/db/update-store");
  const { eq } = await import("drizzle-orm");
  const device = randomUUID();
  const id = randomUUID();

  afterAll(async () => {
    await db().delete(gameUpdates).where(eq(gameUpdates.deviceId, device));
  });

  it("stores update requests, marks them emailed and counts them per device", async () => {
    const hourAgo = new Date(Date.now() - 3_600_000);
    await dbUpdateLog.add({ id, game: "the-game", kind: "new", directions: "Add glass blocks to build windows with.", deviceId: device });
    await dbUpdateLog.markEmailed(id);
    const [row] = await db().select().from(gameUpdates).where(eq(gameUpdates.id, id));
    expect(row).toMatchObject({ game: "the-game", kind: "new", emailed: true });
    expect(await dbUpdateLog.count(hourAgo, device)).toBe(1);
  });
});


describe.skipIf(!url)("the inbox (Postgres)", async () => {
  process.env.DATABASE_URL = url;
  process.env.INBOX_PASSWORD ??= "test-inbox-password";
  const { db } = await import("@/lib/db");
  const { gameUpdates, gameIdeas } = await import("@/lib/db/schema");
  const { dbUpdateLog } = await import("@/lib/db/update-store");
  const { dbIdeaLog } = await import("@/lib/db/idea-store");
  const { inboxItems, setStatus, sessionCookie } = await import("@/lib/inbox");
  const status = await import("@/app/api/inbox/status/route");
  const exportRoute = await import("@/app/api/inbox/export/route");
  const { eq } = await import("drizzle-orm");
  const device = randomUUID();
  const updateId = randomUUID();
  const ideaId = randomUUID();
  // Worked out when used, so loading this file never checks settings (the suite is skipped without a database).
  const cookieHeader = () => sessionCookie().split(";")[0]!;

  afterAll(async () => {
    await db().delete(gameUpdates).where(eq(gameUpdates.deviceId, device));
    await db().delete(gameIdeas).where(eq(gameIdeas.deviceId, device));
  });

  it("lists ideas and updates, newest first, with text to paste into Claude", async () => {
    await dbUpdateLog.add({ id: updateId, game: "race-and-stream", kind: "new", directions: "A new track at 10k subs, with a big jump.", deviceId: device });
    await dbIdeaLog.add({ id: ideaId, kind: "sports", goal: "finish", challenge: "players", reward: "upgrades", title: "Test Cup", description: "A test idea for the inbox page.", deviceId: device });
    const items = await inboxItems();
    const u = items.updates.find((x) => x.id === updateId)!;
    const i = items.ideas.find((x) => x.id === ideaId)!;
    expect(u).toMatchObject({ status: "new", game: "race-and-stream", device: device.slice(0, 6) });
    expect(u.copy).toContain("An update idea for an existing game");
    expect(u.copy).toContain("A new track at 10k subs");
    expect(i.copy).toContain("Name: Test Cup");
  });

  it("marks items planned, built or skipped (only when unlocked)", async () => {
    expect(await setStatus("update", updateId, "planned")).toBe(true);
    const res = await status.POST(new Request("https://x/l-games/api/inbox/status", { method: "POST", body: JSON.stringify({ type: "idea", id: ideaId, status: "built" }), headers: { cookie: cookieHeader() } }));
    expect(res.status).toBe(200);
    const items = await inboxItems();
    expect(items.updates.find((x) => x.id === updateId)!.status).toBe("planned");
    expect(items.ideas.find((x) => x.id === ideaId)!.status).toBe("built");
    expect(await setStatus("idea", randomUUID(), "built")).toBe(false);
  });

  it("exports as JSON when unlocked, or on a Vercel preview", async () => {
    expect((await exportRoute.GET(new Request("https://x/l-games/api/inbox/export", { headers: { cookie: cookieHeader() } }))).status).toBe(200);
    process.env.VERCEL_ENV = "preview";
    try {
      expect((await exportRoute.GET(new Request("https://x/l-games/api/inbox/export"))).status).toBe(200);
    } finally {
      delete process.env.VERCEL_ENV;
    }
  });
});
