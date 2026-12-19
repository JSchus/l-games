/** Goal Rush and Gridiron Legends against Postgres, through the real API routes. Skipped without TEST_DATABASE_URL. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("team sports (Postgres)", async () => {
  process.env.DATABASE_URL = url;
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { db } = await import("@/lib/db");
  const { rbbPlayers, sportTeams, sportPlayers } = await import("@/lib/db/schema");
  const { inArray, eq, and } = await import("drizzle-orm");
  const { START_COINS, STAGES, trainCost } = await import("@/lib/sports");
  const signup = await import("@/app/api/rbb/signup/route");
  const stateRoute = await import("@/app/api/sports/[sport]/state/route");
  const play = await import("@/app/api/sports/[sport]/play/route");
  const team = await import("@/app/api/sports/[sport]/team/route");
  const challenges = await import("@/app/api/sports/[sport]/challenges/route");
  const answer = await import("@/app/api/sports/[sport]/challenges/[id]/route");

  const tag = randomUUID().slice(0, 6);
  const ann = `ann_${tag}`;
  const ben = `ben_${tag}`;
  const base = "https://l-games.vercel.app/l-games/api/";
  const req = (path: string, body?: unknown, cookie?: string) =>
    new Request(base + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, headers: cookie ? { cookie } : {} });
  const ctx = (sport: string) => ({ params: Promise.resolve({ sport }) });
  const ctxId = (sport: string, id: string) => ({ params: Promise.resolve({ sport, id }) });
  const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test reads loose JSON
  const json = (res: Response) => res.json() as Promise<any>;
  const state = async (sport: string, cookie: string) => json(await stateRoute.GET(req(`sports/${sport}/state`, undefined, cookie), ctx(sport)));

  afterAll(async () => {
    await db().delete(rbbPlayers).where(inArray(rbbPlayers.usernameKey, [ann, ben]));
  });

  let a = "";
  let b = "";

  it("uses the same L Games account, and makes a team on first visit", async () => {
    a = cookieOf(await signup.POST(req("rbb/signup", { username: ann, password: "kickoff1", grownUp: true })));
    b = cookieOf(await signup.POST(req("rbb/signup", { username: ben, password: "kickoff2", grownUp: true })));
    expect((await stateRoute.GET(req("sports/goal-rush/state"), ctx("goal-rush"))).status).toBe(401);
    expect((await stateRoute.GET(req("sports/hockey/state", undefined, a), ctx("hockey"))).status).toBe(404);
    const s = await state("goal-rush", a);
    expect(s.coins).toBe(START_COINS);
    expect(s.team.players).toHaveLength(11);
    expect(s.season).toMatchObject({ number: 1, stage: 0 });
    expect(s.offers).toHaveLength(6);
    // A separate team per sport.
    expect((await state("gridiron-legends", a)).team.players).toHaveLength(10);
    // Visiting again doesn't make a second team.
    expect((await state("goal-rush", a)).team.name).toBe(s.team.name);
  });

  it("trains a player for coins, only once per tap", async () => {
    const s = await state("goal-rush", a);
    const p = s.team.players[0];
    const [x, y] = await Promise.all([
      play.POST(req("sports/goal-rush/play", { action: "train", slot: p.slot }, a), ctx("goal-rush")),
      play.POST(req("sports/goal-rush/play", { action: "train", slot: p.slot }, a), ctx("goal-rush")),
    ]);
    // One goes through; the other is turned away (coins already spent, or the rating already changed).
    const codes = [x.status, y.status].sort();
    expect(codes[0]).toBe(200);
    expect([402, 409]).toContain(codes[1]);
    const after = await state("goal-rush", a);
    expect(after.team.players[0].rating).toBe(p.rating + 2);
    expect(after.coins).toBe(START_COINS - trainCost(p.rating));
  });

  it("signs a player from the market, replacing the weakest in that position", async () => {
    const annId = (await db().select().from(rbbPlayers).where(eq(rbbPlayers.usernameKey, ann)))[0]!.id;
    const t = (await db().select().from(sportTeams).where(and(eq(sportTeams.sport, "goal-rush"), eq(sportTeams.playerId, annId))))[0]!;
    await db().update(sportTeams).set({ coins: 5000 }).where(eq(sportTeams.id, t.id));
    const s = await state("goal-rush", a);
    const offer = s.offers[0];
    expect((await play.POST(req("sports/goal-rush/play", { action: "sign", offer: 0, version: s.marketVersion + 1 }, a), ctx("goal-rush"))).status).toBe(409);
    const res = await json(await play.POST(req("sports/goal-rush/play", { action: "sign", offer: 0, version: s.marketVersion }, a), ctx("goal-rush")));
    expect(res.state.coins).toBe(5000 - offer.price);
    expect(res.state.marketVersion).toBe(s.marketVersion + 1);
    expect(res.state.team.players.some((p: { name: string; rating: number }) => p.name === offer.name && p.rating === offer.rating)).toBe(true);
    // The same offer can't be bought twice.
    expect((await play.POST(req("sports/goal-rush/play", { action: "sign", offer: 0, version: s.marketVersion }, a), ctx("goal-rush"))).status).toBe(409);
  });

  it("plays season matches: wins move on, and winning the Final gives a trophy and a new season", async () => {
    const r = await json(await play.POST(req("sports/goal-rush/play", { action: "match", tactic: "attack" }, a), ctx("goal-rush")));
    expect(r.match.events.length).toBeGreaterThan(0);
    expect(r.state.season.stage).toBe(r.match.winner === 0 ? 1 : 0);
    // Make the team unbeatable and jump to the Final.
    const pid = (await db().select().from(rbbPlayers).where(eq(rbbPlayers.usernameKey, ann)))[0]!.id;
    const t = (await db().select().from(sportTeams).where(and(eq(sportTeams.playerId, pid), eq(sportTeams.sport, "goal-rush"))))[0]!;
    await db().update(sportPlayers).set({ rating: 99 }).where(eq(sportPlayers.teamId, t.id));
    await db().update(sportTeams).set({ stage: STAGES - 1 }).where(eq(sportTeams.id, t.id));
    let s = await state("goal-rush", a);
    for (let i = 0; i < 10 && s.season.number === 1; i++) s = (await json(await play.POST(req("sports/goal-rush/play", { action: "match", tactic: "balanced" }, a), ctx("goal-rush")))).state;
    expect(s.season).toMatchObject({ number: 2, stage: 0 });
    expect(s.team.trophies).toBe(1);
  });

  it("shows a friend's team without their coins", async () => {
    expect((await team.GET(req(`sports/gridiron-legends/team?u=nobody_${tag}`, undefined, a), ctx("gridiron-legends"))).status).toBe(404);
    expect((await team.GET(req(`sports/gridiron-legends/team?u=${ben}`, undefined, a), ctx("gridiron-legends"))).status).toBe(404); // not started yet
    await state("gridiron-legends", b);
    const t = await json(await team.GET(req(`sports/gridiron-legends/team?u=${ben.toUpperCase()}`, undefined, a), ctx("gridiron-legends")));
    expect(t.owner).toBe(ben);
    expect(t.players).toHaveLength(10);
    expect(t).not.toHaveProperty("coins");
  });

  it("challenges a friend, who accepts with their own tactic; rewards are given once", async () => {
    expect((await challenges.POST(req("sports/gridiron-legends/challenges", { to: ann, tactic: "attack" }, a), ctx("gridiron-legends"))).status).toBe(400);
    expect((await challenges.POST(req("sports/gridiron-legends/challenges", { to: ben, tactic: "attack" }, a), ctx("gridiron-legends"))).status).toBe(201);
    const bs = await state("gridiron-legends", b);
    expect(bs.incoming).toHaveLength(1);
    const id = bs.incoming[0].id;
    const before = { a: (await state("gridiron-legends", a)).coins, b: bs.coins };
    // Only the friend it was sent to can answer it.
    expect((await answer.POST(req(`sports/gridiron-legends/challenges/${id}`, { accept: true, tactic: "defend" }, a), ctxId("gridiron-legends", id))).status).toBe(404);
    const res = await json(await answer.POST(req(`sports/gridiron-legends/challenges/${id}`, { accept: true, tactic: "defend" }, b), ctxId("gridiron-legends", id)));
    expect(res.match.names).toHaveLength(2);
    const after = { a: (await state("gridiron-legends", a)).coins, b: res.state.coins };
    const gained = [after.a - before.a, after.b - before.b].sort((x, y) => x - y);
    expect(gained).toEqual([10, 50]);
    expect((await answer.POST(req(`sports/gridiron-legends/challenges/${id}`, { accept: true, tactic: "defend" }, b), ctxId("gridiron-legends", id))).status).toBe(404);
    const hist = (await state("gridiron-legends", a)).history;
    expect(hist[0]).toMatchObject({ opponent: ben });
    // A challenge in one sport doesn't show up in the other.
    expect((await state("goal-rush", b)).incoming).toHaveLength(0);
  });

  it("lets a friend say no thanks", async () => {
    await challenges.POST(req("sports/gridiron-legends/challenges", { to: ben, tactic: "balanced" }, a), ctx("gridiron-legends"));
    const id = (await state("gridiron-legends", b)).incoming[0].id;
    expect((await answer.POST(req(`sports/gridiron-legends/challenges/${id}`, { accept: false }, b), ctxId("gridiron-legends", id))).status).toBe(200);
    expect((await state("gridiron-legends", b)).incoming).toHaveLength(0);
  });
});
