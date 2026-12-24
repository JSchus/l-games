import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// The game's rules live in a plain script the browser loads; Node loads the same file.
const G = createRequire(import.meta.url)("../public/guard-the-bed/logic.js");
const T = G.T;

type Match = ReturnType<typeof G.newMatch>;
const quiet = () => {
  // A match where the computer teams stand still, to test one rule at a time.
  const m: Match = G.newMatch({ seed: 7 });
  for (const p of m.players) if (p.idx !== 0) p.bot = false;
  return m;
};
const run = (m: Match, seconds: number, input = {}) => {
  for (let t = 0; t < seconds; t += 1 / 30) G.step(m, 1 / 30, input);
};
const at = (m: Match, x: number, y: number) => G.tileAt(m, x, y);

describe("Guard the Bed: the islands", () => {
  it("gives each of the 4 teams a bed, a spawner and two merchants", () => {
    const m = quiet();
    expect(m.teams.map((t: { name: string }) => t.name)).toEqual(["Blue", "Red", "Green", "Yellow"]);
    for (const t of m.teams) {
      expect(at(m, t.bedX, t.bedY)).toBe(T.BED);
      expect(at(m, t.shops.blocks.x, t.shops.blocks.y)).toBe(T.SHOP_BLOCKS);
      expect(at(m, t.shops.effects.x, t.shops.effects.y)).toBe(T.SHOP_EFFECTS);
      expect(m.piles.some((p: { team: number }) => p.team === t.idx)).toBe(true);
      expect(G.isFloor(at(m, t.spawnX, t.spawnY))).toBe(true);
    }
    const fresh = G.newMatch({ seed: 7 });
    expect(fresh.players[0]).toMatchObject({ name: "You", char: "bear", bot: false });
    expect(fresh.players.slice(1).every((p: { bot: boolean }) => p.bot)).toBe(true);
  });

  it("spawners drop iron and gold that you pick up by standing on them", () => {
    const m = quiet();
    const you = m.players[0];
    run(m, 10);
    const pile = m.piles.find((p: { team: number }) => p.team === 0);
    expect(pile.iron).toBe(10);
    expect(pile.gold).toBe(2);
    you.x = pile.x + 0.5;
    you.y = pile.y + 0.5;
    G.step(m, 1 / 30, {});
    expect(you.iron).toBe(10);
    expect(you.gold).toBe(2);
    expect(pile.iron).toBe(0);
  });
});

describe("Guard the Bed: moving, building and breaking", () => {
  it("never lets you walk off the edge by yourself", () => {
    const m = quiet();
    const you = m.players[0];
    run(m, 4, { mx: -1, my: 0 });
    expect(you.dead).toBe(false);
    expect(G.isFloor(at(m, Math.floor(you.x), Math.floor(you.y)))).toBe(true);
  });

  it("lays a plank when facing the sky, and a wall when facing ground", () => {
    const m = quiet();
    const you = m.players[0];
    // Stand on the right edge of the home island (x = 9), facing the sky.
    you.x = 9.5;
    you.y = 8.5;
    you.fx = 1;
    you.fy = 0;
    expect(G.step(m, 1 / 30, { place: true }).reason).toMatch(/No planks/);
    you.blocks.plank = 2;
    expect(G.step(m, 1 / 30, { place: true }).placed).toBe("plank");
    expect(at(m, 10, 8)).toBe(T.PLANK);
    expect(you.blocks.plank).toBe(1);
    run(m, 0.3);
    // Now the plank is ground: the next tap puts a wall on it.
    you.blocks.wool = 1;
    expect(G.step(m, 1 / 30, { place: true }).placed).toBe("wool");
    expect(at(m, 10, 8)).toBe(T.WOOL);
  });

  it("breaks walls in a few hits, and puts the ground back", () => {
    const m = quiet();
    const you = m.players[0];
    you.x = 9.5;
    you.y = 8.5;
    you.fx = 1;
    you.fy = 0;
    you.blocks.plank = 1;
    G.step(m, 1 / 30, { place: true });
    run(m, 0.3);
    you.blocks.stone = 1;
    you.sel = "stone";
    G.step(m, 1 / 30, { place: true });
    expect(at(m, 10, 8)).toBe(T.STONE);
    let hits = 0;
    while (at(m, 10, 8) === T.STONE && hits < 20) {
      G.step(m, 0.5, { hit: true });
      hits++;
    }
    expect(hits).toBe(7);
    expect(at(m, 10, 8)).toBe(T.PLANK);
  });

  it("can't hit your own bed, but breaks an enemy bed in 5 hits", () => {
    const m = quiet();
    const you = m.players[0];
    const home = m.teams[0];
    you.x = home.bedX - 0.5;
    you.y = home.bedY + 0.5;
    you.fx = 1;
    you.fy = 0;
    for (let i = 0; i < 6; i++) G.step(m, 0.5, { hit: true });
    expect(home.bed).toBe(true);

    const red = m.teams[1];
    you.x = red.bedX - 0.5;
    you.y = red.bedY + 0.5;
    for (let i = 0; i < 4; i++) G.step(m, 0.5, { hit: true });
    expect(red.bed).toBe(true);
    G.step(m, 0.5, { hit: true });
    expect(red.bed).toBe(false);
    expect(at(m, red.bedX, red.bedY)).toBe(T.GRASS);
    expect(m.teams[0].beds).toBe(1);
    expect(m.msgs.at(-1).text).toMatch(/You broke Red's bed/);
  });
});

describe("Guard the Bed: knock-outs and the end", () => {
  it("brings you back while your bed stands, and not after it's broken", () => {
    const m = quiet();
    const you = m.players[0];
    you.hp = 0.5;
    const red = m.players[1];
    red.x = you.x + 0.6;
    red.y = you.y;
    red.fx = -1;
    red.fy = 0;
    red.iron = 0;
    you.iron = 9;
    // Red hits you (Red is a still player here; drive its hit by hand).
    red.bot = true;
    red.ai.goal = { kind: "fight", key: "f0", who: 0 };
    red.ai.think = 99;
    G.step(m, 1 / 30, {});
    expect(you.dead).toBe(true);
    expect(red.iron).toBe(9);
    expect(m.teams[1].kills).toBe(1);
    red.bot = false;
    run(m, 4.1);
    expect(you.dead).toBe(false);
    expect(you.hp).toBe(G.stats(you).maxHp);

    m.teams[0].bed = false;
    you.hp = 0;
    you.x = 0.5; // over the sky
    you.y = 0.5;
    G.step(m, 1 / 30, {});
    expect(you.out).toBe(true);
    expect(m.over).toBe(true);
    expect(m.result).toMatchObject({ won: false, place: 4 });
  });

  it("starts the gold rush at 4:00 left and breaks every bed at 2:00 left", () => {
    const m = quiet();
    run(m, G.GOLD_RUSH_AT + 0.1);
    expect(m.phase).toBe(1);
    expect(m.teams.every((t: { bed: boolean }) => t.bed)).toBe(true);
    run(m, G.BED_COLLAPSE_AT - G.GOLD_RUSH_AT);
    expect(m.phase).toBe(2);
    expect(m.teams.every((t: { bed: boolean }) => !t.bed)).toBe(true);
  });

  it("ends at time up, and the most points wins", () => {
    const m = quiet();
    m.teams[0].kills = 3;
    run(m, G.MATCH_SECONDS + 0.1);
    expect(m.over).toBe(true);
    expect(m.result).toMatchObject({ won: true, place: 1, kills: 3 });
  });

  it("you win when you're the last team standing", () => {
    const m = quiet();
    for (const p of m.players.slice(1)) {
      m.teams[p.team].bed = false;
      p.x = 0.5;
      p.y = 0.5;
    }
    G.step(m, 1 / 30, {});
    expect(m.over).toBe(true);
    expect(m.result).toMatchObject({ won: true, place: 1 });
  });
});

describe("Guard the Bed: the merchants", () => {
  it("sells blocks and effects only when you stand next to them", () => {
    const m = quiet();
    const you = m.players[0];
    you.iron = 20;
    you.gold = 20;
    expect(G.buy(m, 0, "plank").ok).toBe(false);
    const shop = m.teams[0].shops.blocks;
    you.x = shop.x + 1.5;
    you.y = shop.y + 0.5;
    expect(G.nearShop(m, you)).toBe("blocks");
    expect(G.buy(m, 0, "plank")).toMatchObject({ ok: true });
    expect(you.blocks.plank).toBe(8);
    expect(you.iron).toBe(16);
    expect(G.buy(m, 0, "speed").ok).toBe(false);

    const fx = m.teams[0].shops.effects;
    you.x = fx.x + 0.5;
    you.y = fx.y + 1.5;
    expect(G.nearShop(m, you)).toBe("effects");
    const before = G.stats(you);
    expect(G.buy(m, 0, "health").ok).toBe(true);
    expect(G.stats(you).maxHp).toBe(before.maxHp + 5);
    expect(you.hp).toBe(before.maxHp + 5);
    expect(G.buy(m, 0, "health").reason).toMatch(/already/);
    expect(G.buy(m, 0, "speed").ok).toBe(true);
    expect(G.stats(you).speed).toBeCloseTo(before.speed * 1.25);
    expect(G.buy(m, 0, "strength").ok).toBe(true); // 20 - 6 - 5 - 7 = 2 gold left
    expect(G.buy(m, 0, "tough").reason).toMatch(/Not enough/);
  });
});

describe("Guard the Bed: computer teams", () => {
  it("finds a way across the sky, bridging and breaking walls", () => {
    const m = quiet();
    const red = m.teams[1];
    const walk = G.findPath(m, 4, 6, (x: number, y: number) => x === red.bedX && y === red.bedY, {});
    expect(walk).toBeNull();
    const bridge = G.findPath(m, 4, 6, (x: number, y: number) => x === red.bedX && y === red.bedY, { voidCost: 3, walls: true });
    expect(bridge.path.at(-1)).toEqual({ x: red.bedX, y: red.bedY });
  });

  it("always finishes a match, at every level", { timeout: 30_000 }, () => {
    const winners = new Set<number>();
    for (const difficulty of ["easy", "normal", "hard"])
      for (let seed = 1; seed <= 4; seed++) {
        const m = G.newMatch({ seed, difficulty, autopilot: true });
        while (!m.over) G.step(m, 1 / 30, {});
        expect(m.t).toBeLessThanOrEqual(G.MATCH_SECONDS + 0.1);
        expect(m.result.place).toBeGreaterThanOrEqual(1);
        winners.add(m.result.winner);
        // They really play: beds get broken and players get knocked out.
        expect(m.teams.some((t: { bed: boolean }) => !t.bed)).toBe(true);
      }
    expect(winners.size).toBeGreaterThan(1);
  });
});

describe("Guard the Bed: saves and characters", () => {
  it("starts with the bear and unlocks characters with wins", () => {
    let s = G.newSave();
    expect(G.CHARACTERS.filter((c: { id: string }) => G.isUnlocked(s, c.id)).map((c: { id: string }) => c.id)).toEqual(["bear"]);
    let r = G.recordResult(s, { won: false, kills: 2 }, "easy");
    expect(r.unlocked).toEqual([]);
    expect(r.save).toMatchObject({ played: 1, wins: 0, bestKills: 2 });
    r = G.recordResult(r.save, { won: true, kills: 1 }, "hard");
    expect(r.unlocked.map((c: { id: string }) => c.id)).toEqual(["fox"]);
    expect(r.save.winsBy.hard).toBe(1);
    s = r.save;
    expect(G.nextUnlock(s).id).toBe("frog");
  });

  it("reads old or broken saves safely, and won't pick a locked character", () => {
    expect(G.loadSave("not json")).toEqual(G.newSave());
    expect(G.loadSave(JSON.stringify({ wins: 1, character: "dragon" })).character).toBe("bear");
    expect(G.loadSave(JSON.stringify({ wins: 8, character: "dragon", difficulty: "hard" }))).toMatchObject({ character: "dragon", difficulty: "hard" });
  });

  it("gives each character its own power", () => {
    const frog = G.newMatch({ seed: 1, character: "frog" }).players[0];
    expect(frog.blocks.plank).toBe(16);
    const bear = G.newMatch({ seed: 1, character: "bear" }).players[0];
    expect(bear.hp).toBe(12);
    expect(new Set(G.CHARACTERS.map((c: { emoji: string }) => c.emoji)).size).toBe(G.CHARACTERS.length);
  });
});
