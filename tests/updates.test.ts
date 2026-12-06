import { beforeEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "@/lib/games";
import { updateSchema } from "@/lib/update-schema";
import { SUGGESTIONS, UPDATE_KINDS, UPDATES_ALL_PER_HOUR, UPDATES_PER_DEVICE_PER_HOUR } from "@/lib/updates";
import type { NewUpdate } from "@/lib/db/update-store";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgres://test@localhost/test";
});

// A stand-in for the database log, so the route can be tested without Postgres.
const log = vi.hoisted(() => ({ rows: [] as { row: unknown; emailed: boolean; at: number }[] }));
vi.mock("@/lib/db/update-store", async (orig) => ({
  ...(await orig<typeof import("@/lib/db/update-store")>()),
  dbUpdateLog: {
    saves: true,
    add: async (row: NewUpdate) => void log.rows.push({ row, emailed: false, at: Date.now() }),
    markEmailed: async (id: string) => {
      const r = log.rows.find((x) => (x.row as NewUpdate).id === id);
      if (r) r.emailed = true;
    },
    count: async (since: Date, device?: string) =>
      log.rows.filter((x) => x.at > since.getTime() && (!device || (x.row as NewUpdate).deviceId === device)).length,
  },
}));

const { setMailerForTests } = await import("@/lib/mailer");
const { memoryUpdateLog } = await import("@/lib/db/update-store");
const { updateEmail } = await import("@/lib/update-email");
const route = await import("@/app/api/updates/route");

const DEVICE = "0b8f6f0e-2c4b-4c8a-9f5e-1a2b3c4d5e6f";
const device = (n: number) => `${String(n).padStart(8, "0")}-2c4b-4c8a-9f5e-1a2b3c4d5e6f`;
const update = (extra: Record<string, unknown> = {}) => ({
  game: "race-and-stream",
  kind: "new",
  directions: "Add a lava track with a jump in the middle and a speed boost if you land it.",
  device: DEVICE,
  ...extra,
});
const post = (body: unknown) => new Request("https://l-games.vercel.app/l-games/api/updates", { method: "POST", body: JSON.stringify(body) });

describe("the update form", () => {
  it("has kinds of update, each with a design tip", () => {
    expect(UPDATE_KINDS.length).toBeGreaterThanOrEqual(6);
    expect(UPDATE_KINDS.map((k) => k.id)).toContain("fix");
    for (const k of UPDATE_KINDS) expect(k.tip.length).toBeGreaterThan(30);
  });

  it("has ready-made suggestions for every game in the arcade", () => {
    for (const g of GAMES) {
      expect(SUGGESTIONS[g.slug], g.slug).toBeDefined();
      expect(SUGGESTIONS[g.slug]!.length).toBeGreaterThanOrEqual(3);
    }
    for (const slug of Object.keys(SUGGESTIONS)) expect(GAMES.some((g) => g.slug === slug), slug).toBe(true);
  });

  it("only accepts real games and kinds, and directions of a sensible length", () => {
    expect(updateSchema.safeParse(update()).success).toBe(true);
    expect(updateSchema.safeParse(update({ game: "not-a-game" })).success).toBe(false);
    expect(updateSchema.safeParse(update({ kind: "nope" })).success).toBe(false);
    expect(updateSchema.safeParse(update({ directions: "too short" })).success).toBe(false);
    expect(updateSchema.safeParse(update({ directions: "x".repeat(1001) })).success).toBe(false);
  });

  it("emails plain text naming the game, the kind and the directions", () => {
    const u = updateSchema.parse(update({ kind: "fix" }));
    const mail = updateEmail("abc", u);
    expect(mail.subject).toBe("Update idea for Race & Stream: Fix something broken");
    expect(mail.text).toContain("Game: 🏁 Race & Stream (public/race-and-stream/)");
    expect(mail.text).toContain(u.directions);
  });
});

describe("sending an update", () => {
  let sent: { to: string[]; subject: string; text: string }[];
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    log.rows = [];
    sent = [];
    setMailerForTests({ send: async (m) => void sent.push(m) });
  });

  it("logs it and emails it to all the reviewers", async () => {
    expect(await (await route.GET()).json()).toEqual({ open: true });
    const res = await route.POST(post(update()));
    expect(res.status).toBe(201);
    expect(log.rows[0]).toMatchObject({ emailed: true, row: { game: "race-and-stream", kind: "new", deviceId: DEVICE } });
    expect(sent[0]!.to).toEqual(["info@companychicago.com", "jeff@jeffschuster.com", "jeffsgotmilk@gmail.com"]);
  });

  it("turns away bad requests and quietly drops robots", async () => {
    expect((await route.POST(post(update({ game: "?" })))).status).toBe(400);
    expect((await route.POST(post(update({ website: "http://spam.example" })))).status).toBe(201);
    expect(log.rows).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it("still keeps the update when the email fails", async () => {
    setMailerForTests({ send: async () => Promise.reject(new Error("down")) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await route.POST(post(update()))).status).toBe(201);
    expect(log.rows[0]).toMatchObject({ emailed: false });
  });

  it("limits each device, and everyone together, per hour", async () => {
    for (let i = 0; i < UPDATES_PER_DEVICE_PER_HOUR; i++) expect((await route.POST(post(update()))).status).toBe(201);
    expect((await route.POST(post(update()))).status).toBe(429);
    for (let i = 1; log.rows.length < UPDATES_ALL_PER_HOUR; i++) expect((await route.POST(post(update({ device: device(i) })))).status).toBe(201);
    expect((await route.POST(post(update({ device: device(999) })))).status).toBe(429);
  });
});

describe("without a database", () => {
  it("still counts requests for the flood limits, but stores nothing", async () => {
    const mem = memoryUpdateLog();
    expect(mem.saves).toBe(false);
    await mem.add({ id: "1", game: "the-game", kind: "new", directions: "x", deviceId: DEVICE });
    expect(await mem.count(new Date(Date.now() - 3_600_000), DEVICE)).toBe(1);
  });
});
