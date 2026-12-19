/**
 * Goal Rush (soccer) and Gridiron Legends (football): the rules, shared by
 * both games. Pure functions, used by the API routes (which own coins,
 * ratings and results) and the tests. All names are made up.
 */

export type SportId = "goal-rush" | "gridiron-legends";
export type Side = "attack" | "defense";
export type Position = { id: string; label: string; side: Side };
export type Tactic = "attack" | "balanced" | "defend";
export const TACTICS: Tactic[] = ["attack", "balanced", "defend"];

export type Sport = {
  id: SportId;
  name: string;
  emoji: string;
  /** One entry per starting slot, in order. */
  slots: Position[];
  /** What a "match" is called, and how its periods are shown. */
  period: (i: number) => string;
};

const P = (id: string, label: string, side: Side): Position => ({ id, label, side });

export const SPORTS: Record<SportId, Sport> = {
  "goal-rush": {
    id: "goal-rush",
    name: "Goal Rush",
    emoji: "⚽",
    slots: [
      P("GK", "Goalkeeper", "defense"),
      P("DEF", "Defender", "defense"),
      P("DEF", "Defender", "defense"),
      P("DEF", "Defender", "defense"),
      P("DEF", "Defender", "defense"),
      P("MID", "Midfielder", "attack"),
      P("MID", "Midfielder", "attack"),
      P("MID", "Midfielder", "attack"),
      P("MID", "Midfielder", "attack"),
      P("FWD", "Forward", "attack"),
      P("FWD", "Forward", "attack"),
    ],
    period: (i) => `${i}'`,
  },
  "gridiron-legends": {
    id: "gridiron-legends",
    name: "Gridiron Legends",
    emoji: "🏈",
    slots: [
      P("QB", "Quarterback", "attack"),
      P("RB", "Running back", "attack"),
      P("WR", "Receiver", "attack"),
      P("WR", "Receiver", "attack"),
      P("OL", "Lineman", "attack"),
      P("DL", "Defensive line", "defense"),
      P("LB", "Linebacker", "defense"),
      P("CB", "Cornerback", "defense"),
      P("S", "Safety", "defense"),
      P("K", "Kicker", "attack"),
    ],
    period: (i) => `Q${i}`,
  },
};

export const isSport = (s: string): s is SportId => s in SPORTS;

/* ---------------------------------------------------------------------- */
/* Random numbers and made-up names                                        */
/* ---------------------------------------------------------------------- */

/** mulberry32: small, well mixed, seeded random numbers. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from any text, for seeding. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;

const FIRST = ["Ace", "Bo", "Cody", "Dex", "Eli", "Finn", "Gus", "Hank", "Ike", "Jax", "Kip", "Leo", "Max", "Nico", "Ozzy", "Pip", "Quinn", "Rex", "Sam", "Tate", "Uli", "Vic", "Wes", "Zane", "Ash", "Blaze", "Cruz", "Drew", "Jett", "Remy"];
const LAST = ["Bolt", "Rivers", "Stone", "Swift", "Hart", "Fox", "Brooks", "Lane", "Storm", "Banks", "Frost", "Knight", "Wilde", "Rocket", "Sparks", "Hill", "Pike", "Cole", "Steel", "Dash", "Moon", "Reed", "Flint", "Gale", "Rowe", "Blaze", "North", "Vance", "Quill", "Thorn"];

/** Team names are built from two pick lists, never typed, so they're always friendly. */
export const CITIES = ["Thunder Falls", "Maple Bay", "Rocket City", "Silver Lake", "Sunny Hills", "Pine Ridge", "Harbor Town", "Crystal Bay", "Iron Valley", "Starport", "Cedar Creek", "Lakeside"];
export const MASCOTS = ["Comets", "Dragons", "Foxes", "Hawks", "Sharks", "Wolves", "Rockets", "Lightning", "Pandas", "Titans", "Owls", "Stingrays"];

export function playerName(r: () => number): string {
  return `${pick(r, FIRST)} ${pick(r, LAST)}`;
}

/* ---------------------------------------------------------------------- */
/* Teams, upgrades and the market                                          */
/* ---------------------------------------------------------------------- */

export const START_COINS = 200;
export const MAX_RATING = 99;
export const TRAIN_GAIN = 2;
export type Roster = { slot: number; position: string; name: string; rating: number }[];

/** A new team: everyone around 50–60. */
export function starterRoster(sport: SportId, seed: number): Roster {
  const r = rng(seed);
  return SPORTS[sport].slots.map((p, slot) => ({ slot, position: p.id, name: playerName(r), rating: 50 + Math.floor(r() * 11) }));
}

export function starterTeamName(seed: number) {
  const r = rng(seed ^ 0x9e3779b9);
  return { city: pick(r, CITIES), mascot: pick(r, MASCOTS) };
}

/** Training gets pricier as a player gets better. */
export const trainCost = (rating: number) => 20 + rating * 2;

export type Offer = { position: string; label: string; name: string; rating: number; price: number };

/** Six players to sign, the same until something is bought (then a new set comes). */
export function market(sport: SportId, teamId: string, version: number, season: number): Offer[] {
  const r = rng(hash(`${sport}:${teamId}:${version}`));
  const slots = SPORTS[sport].slots;
  return Array.from({ length: 6 }, () => {
    const p = pick(r, slots);
    const rating = Math.min(MAX_RATING, 58 + Math.floor(r() * 18) + (season - 1) * 4);
    return { position: p.id, label: p.label, name: playerName(r), rating, price: priceFor(rating) };
  });
}

export const priceFor = (rating: number) => Math.round(Math.max(60, (rating - 45) * 8) / 10) * 10;

/** Which slot a signing replaces: the weakest player in that position. */
export function slotToReplace(roster: Roster, position: string): number | undefined {
  const same = roster.filter((p) => p.position === position).sort((a, b) => a.rating - b.rating);
  return same[0]?.slot;
}

/** Average rating of a side (attack or defense). */
export function sideRating(sport: SportId, roster: Roster, side: Side): number {
  const slots = SPORTS[sport].slots;
  const ps = roster.filter((p) => slots[p.slot]?.side === side);
  return ps.length ? ps.reduce((n, p) => n + p.rating, 0) / ps.length : 50;
}

export const overall = (sport: SportId, roster: Roster) =>
  Math.round((sideRating(sport, roster, "attack") + sideRating(sport, roster, "defense")) / 2);

/* ---------------------------------------------------------------------- */
/* The season: beat 7 teams in a row, then win the Final                   */
/* ---------------------------------------------------------------------- */

export const STAGES = 8;
export const stageName = (stage: number) => (stage === STAGES - 1 ? "The Final" : `Match ${stage + 1}`);

export type Opponent = { name: string; attack: number; defense: number; rating: number };

export function opponent(sport: SportId, season: number, stage: number): Opponent {
  const r = rng(hash(`${sport}:opp:${season}:${stage}`));
  const base = Math.min(95, 48 + stage * 3 + (season - 1) * 6);
  const attack = Math.min(MAX_RATING, base + Math.floor(r() * 5) - 2);
  const defense = Math.min(MAX_RATING, base + Math.floor(r() * 5) - 2);
  return { name: `${pick(r, CITIES)} ${pick(r, MASCOTS)}`, attack, defense, rating: Math.round((attack + defense) / 2) };
}

/** Coins for a result against the computer; the Final pays the most. */
export function matchReward(stage: number, won: boolean): number {
  if (!won) return 10;
  return stage === STAGES - 1 ? 300 : 40 + 10 * stage;
}
export const FRIEND_WIN_COINS = 50;
export const FRIEND_LOSE_COINS = 10;

/* ---------------------------------------------------------------------- */
/* Matches                                                                 */
/* ---------------------------------------------------------------------- */

export type Strength = { attack: number; defense: number };
export type MatchEvent = { when: string; team: 0 | 1; text: string; score: [number, number] };
export type MatchResult = { sport: SportId; score: [number, number]; winner: 0 | 1; events: MatchEvent[]; names: [string, string]; extra?: string };

/** Tactics trade attack for defense: a real choice before every match. */
export function withTactic(s: Strength, t: Tactic): Strength {
  const d = t === "attack" ? 6 : t === "defend" ? -6 : 0;
  return { attack: s.attack + d, defense: s.defense - d };
}

/** Chance that one attack scores against a defense (clamped so upsets can happen). */
const chance = (attack: number, defense: number, base: number, spread = 30) => Math.min(0.9, Math.max(0.03, base * (1 + (attack - defense) / spread)));

export function playMatch(sport: SportId, a: Strength, b: Strength, names: [string, string], seed: number): MatchResult {
  return sport === "goal-rush" ? soccer(a, b, names, seed) : football(a, b, names, seed);
}

function soccer(a: Strength, b: Strength, names: [string, string], seed: number): MatchResult {
  const r = rng(seed);
  const teams = [a, b];
  const score: [number, number] = [0, 0];
  const events: MatchEvent[] = [];
  const minutes = Array.from({ length: 16 }, () => 1 + Math.floor(r() * 90)).sort((x, y) => x - y);
  for (const m of minutes) {
    const t = (r() < 0.5 ? 0 : 1) as 0 | 1;
    const p = chance(teams[t]!.attack, teams[1 - t]!.defense, 0.22);
    if (r() < p) {
      score[t]++;
      events.push({ when: `${m}'`, team: t, text: pick(r, ["GOAL! A rocket into the top corner!", "GOAL! A header from the corner kick!", "GOAL! Slotted past the keeper!", "GOAL! A brilliant solo run!"]), score: [score[0], score[1]] });
    } else if (r() < 0.35) {
      events.push({ when: `${m}'`, team: t, text: pick(r, ["Shot... saved by the keeper!", "Just wide of the post!", "Off the crossbar!", "Blocked by a defender!"]), score: [score[0], score[1]] });
    }
  }
  let winner: 0 | 1;
  let extra: string | undefined;
  if (score[0] === score[1]) {
    // Kids' rules: no draws. A penalty shootout decides it.
    const pens: [number, number] = [0, 0];
    for (let i = 0; i < 5; i++) for (const t of [0, 1] as const) if (r() < chance(teams[t]!.attack, teams[1 - t]!.defense, 0.7)) pens[t]++;
    while (pens[0] === pens[1]) for (const t of [0, 1] as const) if (r() < 0.75) pens[t]++;
    winner = pens[0] > pens[1] ? 0 : 1;
    extra = `Penalties ${pens[0]}–${pens[1]}`;
    events.push({ when: "Pens", team: winner, text: `Penalty shootout! ${names[winner]} win it ${Math.max(...pens)}–${Math.min(...pens)}!`, score: [score[0], score[1]] });
  } else winner = score[0] > score[1] ? 0 : 1;
  return { sport: "goal-rush", score, winner, events, names, extra };
}

function football(a: Strength, b: Strength, names: [string, string], seed: number): MatchResult {
  const r = rng(seed);
  const teams = [a, b];
  const score: [number, number] = [0, 0];
  const events: MatchEvent[] = [];
  const drive = (t: 0 | 1, when: string) => {
    const off = teams[t]!.attack;
    const def = teams[1 - t]!.defense;
    const roll = r();
    const td = chance(off, def, 0.24, 45);
    const fg = td + chance(off, def, 0.16, 45);
    if (roll < td) {
      score[t] += 7;
      events.push({ when, team: t, text: pick(r, ["TOUCHDOWN! A deep pass into the end zone!", "TOUCHDOWN! The running back breaks three tackles!", "TOUCHDOWN! A trick play fools everyone!"]), score: [score[0], score[1]] });
      return true;
    }
    if (roll < fg) {
      score[t] += 3;
      events.push({ when, team: t, text: "Field goal! Right through the posts!", score: [score[0], score[1]] });
      return true;
    }
    if (r() < 0.4) events.push({ when, team: 1 - t as 0 | 1, text: pick(r, ["Interception! What a defensive play!", "Sacked! The defense stops the drive!", "Fourth down stop! Defense holds!"]), score: [score[0], score[1]] });
    return false;
  };
  for (let q = 1; q <= 4; q++) for (let d = 0; d < 2; d++) for (const t of [0, 1] as const) drive(t, `Q${q}`);
  let extra: string | undefined;
  if (score[0] === score[1]) {
    // Overtime: first score wins.
    extra = "Overtime";
    for (let i = 0; i < 20 && score[0] === score[1]; i++) {
      const t = (i % 2) as 0 | 1;
      if (drive(t, "OT")) break;
    }
    if (score[0] === score[1]) {
      const t = (r() < 0.5 ? 0 : 1) as 0 | 1;
      score[t] += 3;
      events.push({ when: "OT", team: t, text: "A last-second field goal wins it in overtime!", score: [score[0], score[1]] });
    }
  }
  const winner: 0 | 1 = score[0] > score[1] ? 0 : 1;
  return { sport: "gridiron-legends", score, winner, events, names, extra };
}
