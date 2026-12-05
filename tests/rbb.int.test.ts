/** Raise, Buy, Battle against Postgres, through the real API routes. Skipped without TEST_DATABASE_URL. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("Raise, Buy, Battle (Postgres)", async () => {
  process.env.DATABASE_URL = url;
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { db } = await import("@/lib/db");
  const { rbbPlayers, rbbDragons } = await import("@/lib/db/schema");
  const { inArray, and, eq } = await import("drizzle-orm");
  const { MAX_XP, eggPrice, START_SILVER, FRUIT_PRICE } = await import("@/lib/dragons");
  const signup = await import("@/app/api/rbb/signup/route");
  const login = await import("@/app/api/rbb/login/route");
  const logout = await import("@/app/api/rbb/logout/route");
  const stateRoute = await import("@/app/api/rbb/state/route");
  const play = await import("@/app/api/rbb/play/route");
  const fights = await import("@/app/api/rbb/fights/route");
  const fight = await import("@/app/api/rbb/fights/[id]/route");

  const tag = randomUUID().slice(0, 6);
  const alice = `alice_${tag}`;
  const bob = `bob_${tag}`;
  const base = "https://l-games.vercel.app/l-games/api/rbb/";
  const post = (path: string, body: unknown, cookie?: string) =>
    new Request(base + path, { method: "POST", body: JSON.stringify(body), headers: cookie ? { cookie } : {} });
  const get = (path: string, cookie?: string) => new Request(base + path, { headers: cookie ? { cookie } : {} });
  const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test reads loose JSON
  const json = (res: Response) => res.json() as Promise<any>;

  afterAll(async () => {
    await db().delete(rbbPlayers).where(inArray(rbbPlayers.usernameKey, [alice, bob]));
  });

  let a = "";
  let b = "";

  it("makes accounts with a made-up username, and only with a grown-up's OK", async () => {
    expect((await signup.POST(post("signup", { username: alice, password: "dragons1" }))).status).toBe(400);
    expect((await signup.POST(post("signup", { username: "no spaces!", password: "dragons1", grownUp: true }))).status).toBe(400);
    expect((await signup.POST(post("signup", { username: alice, password: "123", grownUp: true }))).status).toBe(400);
    const res = await signup.POST(post("signup", { username: alice, password: "dragons1", grownUp: true }));
    expect(res.status).toBe(201);
    a = cookieOf(res);
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/);
    expect(res.headers.get("set-cookie")).toMatch(/Path=\/l-games/);
    expect((await signup.POST(post("signup", { username: alice.toUpperCase(), password: "other123", grownUp: true }))).status).toBe(409);
    b = cookieOf(await signup.POST(post("signup", { username: bob, password: "dragons2", grownUp: true })));
  });

  it("never stores the password itself", async () => {
    const [row] = await db().select().from(rbbPlayers).where(eq(rbbPlayers.usernameKey, alice));
    expect(row!.passwordHash).toMatch(/^scrypt\$/);
    expect(row!.passwordHash).not.toContain("dragons1");
  });

  it("starts with silver and a free first egg", async () => {
    const s = await json(await stateRoute.GET(get("state", a)));
    expect(s.username).toBe(alice);
    expect(s.silver).toBe(START_SILVER);
    expect(s.worlds).toBe(1);
    expect(s.species[0].dragon).toMatchObject({ level: 1, stage: "Egg" });
    expect(s.species[1].open).toBe(false);
    expect((await stateRoute.GET(get("state"))).status).toBe(401);
  });

  it("signs in and out, and slows down password guessing", async () => {
    expect((await login.POST(post("login", { username: alice, password: "wrong" }))).status).toBe(401);
    const ok = await login.POST(post("login", { username: alice.toUpperCase(), password: "dragons1" }));
    expect(ok.status).toBe(200);
    const c = cookieOf(ok);
    expect((await stateRoute.GET(get("state", c))).status).toBe(200);
    await logout.POST(post("logout", {}, c));
    expect((await stateRoute.GET(get("state", c))).status).toBe(401);

    const guesser = `guess_${tag}`;
    for (let i = 0; i < 10; i++) await login.POST(post("login", { username: guesser, password: "x" }));
    expect((await login.POST(post("login", { username: guesser, password: "x" }))).status).toBe(429);
  });

  it("trains (with a rest between goes), feeds dragon fruit and battles rivals", async () => {
    const t1 = await play.POST(post("play", { action: "train", species: 0 }, a));
    expect(t1.status).toBe(200);
    expect((await json(t1)).state.species[0].dragon.xp).toBe(5);
    expect((await play.POST(post("play", { action: "train", species: 0 }, a))).status).toBe(429);

    const f = await json(await play.POST(post("play", { action: "fruit", species: 0 }, a)));
    expect(f.state.silver).toBe(START_SILVER - FRUIT_PRICE);
    expect(f.state.species[0].dragon.xp).toBe(35);

    const r = await json(await play.POST(post("play", { action: "rival", species: 0 }, a)));
    expect(r.battle.turns.length).toBeGreaterThan(0);
    expect(r.state.species[0].dragon.xp).toBeGreaterThan(35);

    expect((await play.POST(post("play", { action: "rival", species: 3 }, a))).status).toBe(404);
  });

  it("won't let you spend silver you don't have, or buy eggs from closed worlds", async () => {
    expect((await play.POST(post("play", { action: "egg", species: 1 }, a))).status).toBe(403);
    // Fully grow the first dragon: world 2 opens.
    const [pa] = await db().select().from(rbbPlayers).where(eq(rbbPlayers.usernameKey, alice));
    await db().update(rbbDragons).set({ xp: MAX_XP }).where(and(eq(rbbDragons.playerId, pa!.id), eq(rbbDragons.species, 0)));
    await db().update(rbbPlayers).set({ silver: 0 }).where(eq(rbbPlayers.id, pa!.id));
    expect((await play.POST(post("play", { action: "egg", species: 1 }, a))).status).toBe(402);
    expect((await play.POST(post("play", { action: "fruit", species: 0 }, a))).status).toBe(409);

    await db().update(rbbPlayers).set({ silver: eggPrice(1) }).where(eq(rbbPlayers.id, pa!.id));
    // Two taps at once: only one egg, and the silver is only spent once.
    const [x, y] = await Promise.all([
      play.POST(post("play", { action: "egg", species: 1 }, a)),
      play.POST(post("play", { action: "egg", species: 1 }, a)),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 402].sort((p, q) => p - q));
    const s = await json(await stateRoute.GET(get("state", a)));
    expect(s.silver).toBe(0);
    expect(s.worlds).toBe(2);
    expect(s.species[1].dragon).not.toBeNull();
  });

  it("sends a fight request to a friend, who accepts with their own dragon", async () => {
    expect((await fights.POST(post("fights", { to: "nobody_" + tag, species: 0 }, a))).status).toBe(404);
    expect((await fights.POST(post("fights", { to: alice, species: 0 }, a))).status).toBe(400);
    expect((await fights.POST(post("fights", { to: bob, species: 5 }, a))).status).toBe(404);
    const sent = await fights.POST(post("fights", { to: bob, species: 0 }, a));
    expect(sent.status).toBe(201);

    const bs = await json(await stateRoute.GET(get("state", b)));
    expect(bs.incoming).toHaveLength(1);
    expect(bs.incoming[0].from).toBe(alice);
    const id = bs.incoming[0].id;

    // Only the friend it was sent to can answer it.
    expect((await fight.POST(post(`fights/${id}`, { accept: true, species: 0 }, a), { params: Promise.resolve({ id }) })).status).toBe(404);

    const before = { a: (await json(await stateRoute.GET(get("state", a)))).silver, b: bs.silver };
    const res = await fight.POST(post(`fights/${id}`, { accept: true, species: 0 }, b), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    const out = await json(res);
    expect(out.battle.fighters[0].owner).toBe(alice);
    expect(out.battle.fighters[1].owner).toBe(bob);
    // A grown dragon beats an egg.
    expect(out.battle.winner).toBe(0);

    const after = { a: (await json(await stateRoute.GET(get("state", a)))).silver, b: out.state.silver };
    expect(after.a - before.a).toBe(25);
    expect(after.b - before.b).toBe(5);
    // It can't be answered twice.
    expect((await fight.POST(post(`fights/${id}`, { accept: true, species: 0 }, b), { params: Promise.resolve({ id }) })).status).toBe(404);
    const hist = (await json(await stateRoute.GET(get("state", a)))).history;
    expect(hist[0]).toMatchObject({ opponent: bob, youWon: true });
  });

  it("lets a friend say no thanks", async () => {
    await fights.POST(post("fights", { to: bob, species: 0 }, a));
    const id = (await json(await stateRoute.GET(get("state", b)))).incoming[0].id;
    const res = await fight.POST(post(`fights/${id}`, { accept: false }, b), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect((await json(await stateRoute.GET(get("state", b)))).incoming).toHaveLength(0);
  });
});
