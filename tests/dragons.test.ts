import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import {
  MAX_LEVEL,
  MAX_XP,
  SPECIES,
  USERNAME_RE,
  battle,
  eggPrice,
  isGrown,
  isMaster,
  levelFromXp,
  rivalFor,
  stage,
  unlockedWorlds,
  xpToReach,
} from "@/lib/dragons";

const RBB = createRequire(import.meta.url)("../public/raise-buy-battle/logic.js");

describe("dragons and worlds", () => {
  it("has 20 original dragons in 20 different worlds that get tougher", () => {
    expect(SPECIES).toHaveLength(20);
    expect(new Set(SPECIES.map((s) => s.name)).size).toBe(20);
    expect(new Set(SPECIES.map((s) => s.world)).size).toBe(20);
    SPECIES.forEach((s, i) => expect(s.id).toBe(i));
    expect(SPECIES[19]!.hp).toBeGreaterThan(SPECIES[0]!.hp);
    expect(SPECIES[19]!.attack).toBeGreaterThan(SPECIES[0]!.attack);
  });

  it("grows from egg to fully grown over 10 levels", () => {
    expect(levelFromXp(0)).toBe(1);
    expect(stage(0)).toBe("Egg");
    expect(levelFromXp(xpToReach(2))).toBe(2);
    expect(levelFromXp(xpToReach(2) - 1)).toBe(1);
    expect(levelFromXp(MAX_XP)).toBe(MAX_LEVEL);
    expect(levelFromXp(MAX_XP * 5)).toBe(MAX_LEVEL);
    expect(isGrown(MAX_XP)).toBe(true);
    expect(isGrown(MAX_XP - 1)).toBe(false);
    expect(stage(MAX_XP)).toBe("Grown");
  });

  it("opens the next world once the world before has a fully grown dragon", () => {
    expect(unlockedWorlds([])).toBe(1);
    expect(unlockedWorlds([{ species: 0, xp: 10 }])).toBe(1);
    expect(unlockedWorlds([{ species: 0, xp: MAX_XP }])).toBe(2);
    expect(unlockedWorlds([{ species: 0, xp: MAX_XP }, { species: 1, xp: MAX_XP }, { species: 3, xp: MAX_XP }])).toBe(3);
    const all = SPECIES.map((s) => ({ species: s.id, xp: MAX_XP }));
    expect(unlockedWorlds(all)).toBe(20);
    expect(isMaster(all)).toBe(true);
    expect(isMaster(all.slice(1))).toBe(false);
  });

  it("gives the first egg free and charges more for later worlds", () => {
    expect(eggPrice(0)).toBe(0);
    expect(eggPrice(1)).toBeGreaterThan(0);
    expect(eggPrice(19)).toBeGreaterThan(eggPrice(1));
  });

  it("only allows made-up usernames of letters, numbers and _", () => {
    expect(USERNAME_RE.test("FireRider42")).toBe(true);
    expect(USERNAME_RE.test("ab")).toBe(false);
    expect(USERNAME_RE.test("has space")).toBe(false);
    expect(USERNAME_RE.test("x".repeat(17))).toBe(false);
  });
});

describe("battles", () => {
  const a = { species: 0, level: 3, owner: "a" };
  const b = { species: 2, level: 3, owner: "b" };

  it("plays out the same way for the same seed, and always ends", () => {
    const one = battle(a, b, 1234);
    expect(battle(a, b, 1234)).toEqual(one);
    expect(one.turns.length).toBeGreaterThan(0);
    expect(one.turns.length).toBeLessThanOrEqual(40);
    const last = one.turns.at(-1)!;
    expect(last.hp[1 - one.winner]).toBeLessThanOrEqual(last.hp[one.winner]);
  });

  it("lets a much stronger dragon win nearly every time", () => {
    let wins = 0;
    for (let seed = 1; seed <= 200; seed++) if (battle({ species: 19, level: 10, owner: "x" }, { species: 0, level: 1, owner: "y" }, seed).winner === 0) wins++;
    expect(wins).toBe(200);
  });

  it("gives a fair chance between equal dragons", () => {
    let wins = 0;
    for (let seed = 1; seed <= 400; seed++) if (battle({ species: 5, level: 5, owner: "x" }, { species: 5, level: 5, owner: "y" }, seed).winner === 0) wins++;
    expect(wins).toBeGreaterThan(100);
    expect(wins).toBeLessThan(300);
  });

  it("matches rivals to the player's level", () => {
    for (let seed = 1; seed < 50; seed++) {
      const r = rivalFor(4, 5, seed);
      expect(r.species).toBe(4);
      expect(Math.abs(r.level - 5)).toBeLessThanOrEqual(1);
    }
    expect(rivalFor(0, 1, 7).level).toBeGreaterThanOrEqual(1);
    expect(rivalFor(0, 10, 7).level).toBeLessThanOrEqual(10);
  });

  it("can be replayed on screen from the turns (page helpers)", () => {
    const fight = battle(a, b, 99);
    const start = RBB.startHp(fight);
    expect(start[0]).toBeGreaterThan(0);
    expect(start[1]).toBeGreaterThan(0);
    expect(RBB.turnText(fight.turns[0], ["Sproutling", "Cinderwing"])).toMatch(/Sproutling|Cinderwing/);
    expect(RBB.turnText({ attacker: 1, move: "bite", damage: 4 }, ["Your Sproutling", "Rival Sproutling"])).toBe("Rival Sproutling bites your Sproutling for 4!");
    expect(RBB.percent(5, 10)).toBe(50);
    expect(RBB.money(12345)).toBe("12,345");
  });
});
