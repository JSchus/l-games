import { describe, expect, it } from "vitest";
import {
  CITIES,
  MASCOTS,
  SPORTS,
  STAGES,
  market,
  matchReward,
  opponent,
  overall,
  playMatch,
  priceFor,
  sideRating,
  slotToReplace,
  starterRoster,
  starterTeamName,
  trainCost,
  withTactic,
  type SportId,
} from "@/lib/sports";

const BOTH: SportId[] = ["goal-rush", "gridiron-legends"];
const even = { attack: 60, defense: 60 };

describe.each(BOTH)("%s", (sport) => {
  it("starts every team with a full, made-up roster around 50–60", () => {
    const r = starterRoster(sport, 42);
    expect(r).toHaveLength(SPORTS[sport].slots.length);
    for (const p of r) {
      expect(p.rating).toBeGreaterThanOrEqual(50);
      expect(p.rating).toBeLessThanOrEqual(60);
      expect(p.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
      expect(p.position).toBe(SPORTS[sport].slots[p.slot]!.id);
    }
    expect(starterRoster(sport, 42)).toEqual(r);
    const { city, mascot } = starterTeamName(42);
    expect(CITIES).toContain(city);
    expect(MASCOTS).toContain(mascot);
  });

  it("plays the same match the same way for the same seed, and never ends in a draw", () => {
    const m = playMatch(sport, even, even, ["A", "B"], 7);
    expect(playMatch(sport, even, even, ["A", "B"], 7)).toEqual(m);
    for (let s = 1; s <= 300; s++) {
      const x = playMatch(sport, even, even, ["A", "B"], s);
      expect(x.score[x.winner]).toBeGreaterThanOrEqual(x.score[1 - x.winner]!);
      if (x.score[0] === x.score[1]) expect(x.extra).toBeTruthy();
      expect(x.events.at(-1)?.score ?? [0, 0]).toEqual(x.score);
    }
  });

  it("gives equal teams a fair chance and makes better teams win more", () => {
    let fair = 0;
    let strong = 0;
    for (let s = 1; s <= 600; s++) {
      if (playMatch(sport, even, even, ["A", "B"], s).winner === 0) fair++;
      if (playMatch(sport, { attack: 75, defense: 75 }, { attack: 55, defense: 55 }, ["A", "B"], s).winner === 0) strong++;
    }
    expect(fair).toBeGreaterThan(240);
    expect(fair).toBeLessThan(360);
    expect(strong).toBeGreaterThan(480);
  });

  it("makes tactics a real trade between scoring and stopping goals", () => {
    expect(withTactic(even, "attack")).toEqual({ attack: 66, defense: 54 });
    expect(withTactic(even, "defend")).toEqual({ attack: 54, defense: 66 });
    let attackFor = 0;
    let defendAgainst = 0;
    for (let s = 1; s <= 400; s++) {
      attackFor += playMatch(sport, withTactic(even, "attack"), even, ["A", "B"], s).score[0];
      defendAgainst += playMatch(sport, withTactic(even, "defend"), even, ["A", "B"], s).score[1];
    }
    let balancedFor = 0;
    let balancedAgainst = 0;
    for (let s = 1; s <= 400; s++) {
      const m = playMatch(sport, even, even, ["A", "B"], s);
      balancedFor += m.score[0];
      balancedAgainst += m.score[1];
    }
    expect(attackFor).toBeGreaterThan(balancedFor);
    expect(defendAgainst).toBeLessThan(balancedAgainst);
  });

  it("has a season that gets harder towards the Final, and harder each season", () => {
    const ratings = Array.from({ length: STAGES }, (_, s) => opponent(sport, 1, s).rating);
    expect(ratings.at(-1)!).toBeGreaterThan(ratings[0]! + 15);
    expect(opponent(sport, 2, 0).rating).toBeGreaterThan(opponent(sport, 1, 0).rating);
    expect(matchReward(STAGES - 1, true)).toBeGreaterThan(matchReward(0, true));
    expect(matchReward(0, false)).toBeGreaterThan(0);
  });

  it("lets a new team win early matches, but needs upgrades for the Final", () => {
    let early = 0;
    let final = 0;
    const first = opponent(sport, 1, 0);
    const last = opponent(sport, 1, STAGES - 1);
    for (let s = 1; s <= 500; s++) {
      if (playMatch(sport, { attack: 55, defense: 55 }, first, ["A", "B"], s).winner === 0) early++;
      if (playMatch(sport, { attack: 55, defense: 55 }, last, ["A", "B"], s).winner === 0) final++;
    }
    expect(early / 500).toBeGreaterThan(0.6);
    expect(final / 500).toBeLessThan(0.25);
    expect(final).toBeGreaterThan(0);
  });

  it("offers a market that stays put until something is bought", () => {
    const a = market(sport, "team-1", 0, 1);
    expect(a).toHaveLength(6);
    expect(market(sport, "team-1", 0, 1)).toEqual(a);
    expect(market(sport, "team-1", 1, 1)).not.toEqual(a);
    for (const o of a) expect(o.price).toBe(priceFor(o.rating));
  });

  it("replaces the weakest player in a position, and works out team ratings", () => {
    const r = starterRoster(sport, 3);
    const pos = SPORTS[sport].slots[1]!.id;
    const weakest = Math.min(...r.filter((p) => p.position === pos).map((p) => p.rating));
    expect(r.find((p) => p.slot === slotToReplace(r, pos))!.rating).toBe(weakest);
    expect(slotToReplace(r, "NOPE")).toBeUndefined();
    expect(sideRating(sport, r, "attack")).toBeGreaterThanOrEqual(50);
    expect(overall(sport, r)).toBeGreaterThanOrEqual(50);
  });
});

describe("prices", () => {
  it("makes training and better players cost more", () => {
    expect(trainCost(80)).toBeGreaterThan(trainCost(50));
    expect(priceFor(80)).toBeGreaterThan(priceFor(60));
    expect(priceFor(40)).toBeGreaterThan(0);
  });
});
