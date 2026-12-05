/**
 * Raise, Buy, Battle: the rules. Pure functions, shared by the API routes
 * (which own every number that matters: silver, XP, battle results) and the tests.
 */

export type Species = {
  id: number;
  name: string;
  world: string;
  emoji: string;
  /** Battle stats at level 1; they grow with level. */
  hp: number;
  attack: number;
  speed: number;
};

/** 20 original dragons, one per world, in the order the worlds unlock. */
export const SPECIES: Species[] = [
  { id: 0, name: "Sproutling", world: "Meadow Vale", emoji: "🌱", hp: 40, attack: 8, speed: 6 },
  { id: 1, name: "Boulderback", world: "Pebble Peaks", emoji: "🪨", hp: 48, attack: 8, speed: 4 },
  { id: 2, name: "Cinderwing", world: "Ember Canyon", emoji: "🔥", hp: 42, attack: 11, speed: 7 },
  { id: 3, name: "Splashfin", world: "Tide Lagoon", emoji: "🌊", hp: 46, attack: 10, speed: 7 },
  { id: 4, name: "Glacierhorn", world: "Frost Hollow", emoji: "❄️", hp: 52, attack: 10, speed: 5 },
  { id: 5, name: "Voltscale", world: "Thunder Plains", emoji: "⚡", hp: 44, attack: 13, speed: 10 },
  { id: 6, name: "Sporeling", world: "Mushroom Marsh", emoji: "🍄", hp: 54, attack: 11, speed: 6 },
  { id: 7, name: "Dunewhisker", world: "Sunsand Dunes", emoji: "🏜️", hp: 50, attack: 13, speed: 8 },
  { id: 8, name: "Prismclaw", world: "Crystal Caves", emoji: "💎", hp: 56, attack: 14, speed: 7 },
  { id: 9, name: "Puffwing", world: "Cloud Kingdom", emoji: "☁️", hp: 52, attack: 14, speed: 11 },
  { id: 10, name: "Vinetail", world: "Jungle Ruins", emoji: "🌿", hp: 60, attack: 15, speed: 8 },
  { id: 11, name: "Magmaw", world: "Lava Lake", emoji: "🌋", hp: 62, attack: 17, speed: 7 },
  { id: 12, name: "Duskmoth", world: "Moonlit Forest", emoji: "🌙", hp: 58, attack: 17, speed: 12 },
  { id: 13, name: "Reefrunner", world: "Coral Reef", emoji: "🐚", hp: 64, attack: 17, speed: 10 },
  { id: 14, name: "Sugarhorn", world: "Candy Cliffs", emoji: "🍭", hp: 66, attack: 18, speed: 10 },
  { id: 15, name: "Tempestide", world: "Storm Sea", emoji: "🌪️", hp: 68, attack: 20, speed: 11 },
  { id: 16, name: "Gearwing", world: "Clockwork City", emoji: "⚙️", hp: 72, attack: 20, speed: 10 },
  { id: 17, name: "Lumenscale", world: "Aurora Peaks", emoji: "🌌", hp: 74, attack: 22, speed: 12 },
  { id: 18, name: "Umbrafang", world: "Shadow Realm", emoji: "🌑", hp: 78, attack: 24, speed: 12 },
  { id: 19, name: "Cosmodrake", world: "Starfall Sky", emoji: "🌠", hp: 84, attack: 26, speed: 13 },
];

export const MAX_LEVEL = 10;
export const START_SILVER = 50;
/** Dragon fruit: price and how much it helps. */
export const FRUIT_PRICE = 15;
export const FRUIT_XP = 30;
/** Training is free but slow. */
export const TRAIN_XP = 5;

/** XP needed to go from level n to n+1. */
export const xpForNext = (level: number) => 20 * level;

/** Total XP needed to reach a level (level 1 = 0 XP). */
export function xpToReach(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpForNext(l);
  return total;
}

/** A dragon's level from its total XP, 1–10. */
export function levelFromXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpToReach(level + 1)) level++;
  return level;
}

/** XP stops counting once a dragon is fully grown. */
export const MAX_XP = xpToReach(MAX_LEVEL);
export const isGrown = (xp: number) => xp >= MAX_XP;

export type Stage = "Egg" | "Hatchling" | "Young" | "Teen" | "Grown";
export function stage(xp: number): Stage {
  const l = levelFromXp(xp);
  if (isGrown(xp)) return "Grown";
  if (l <= 1) return "Egg";
  if (l <= 3) return "Hatchling";
  if (l <= 6) return "Young";
  return "Teen";
}

/** The first egg is free; later worlds' eggs cost more. */
export const eggPrice = (species: number) => (species === 0 ? 0 : 40 * species);

/**
 * Which worlds are open: world 0 always, and each world after a fully grown
 * dragon from the world before it.
 */
export function unlockedWorlds(dragons: { species: number; xp: number }[]): number {
  let open = 1;
  while (open < SPECIES.length && dragons.some((d) => d.species === open - 1 && isGrown(d.xp))) open++;
  return open;
}

export const isMaster = (dragons: { species: number; xp: number }[]) =>
  SPECIES.every((s) => dragons.some((d) => d.species === s.id && isGrown(d.xp)));

/** Silver for beating a world's rival tamer. */
export const rivalReward = (species: number) => 10 + 5 * species;
/** Silver for winning (or losing) a fight against a friend. */
export const FRIEND_WIN_SILVER = 25;
export const FRIEND_LOSE_SILVER = 5;
export const BATTLE_WIN_XP = 15;
export const BATTLE_LOSE_XP = 5;

export type Fighter = { species: number; level: number; owner: string };
export type Turn = { attacker: 0 | 1; move: "bite" | "breath"; damage: number; hp: [number, number] };
export type BattleResult = { winner: 0 | 1; turns: Turn[]; fighters: [Fighter, Fighter] };

/** Small seeded random number generator, so a battle can be replayed exactly. */
export function rng(seed: number) {
  // mulberry32: well mixed even for small seeds like 1, 2, 3.
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function stats(f: Fighter) {
  const sp = SPECIES[f.species]!;
  const g = 1 + 0.25 * (f.level - 1);
  return { hp: Math.round(sp.hp * g), attack: Math.round(sp.attack * g), speed: sp.speed + f.level };
}

/**
 * Two dragons take turns until one faints (at most 40 turns; then the one with
 * more health left wins). Faster dragons go first; a dragon breathes its
 * element every third turn for extra damage.
 */
export function battle(a: Fighter, b: Fighter, seed: number): BattleResult {
  const rand = rng(seed);
  const s = [stats(a), stats(b)] as const;
  const hp: [number, number] = [s[0].hp, s[1].hp];
  const turns: Turn[] = [];
  let who: 0 | 1 = s[0].speed === s[1].speed ? (rand() < 0.5 ? 0 : 1) : s[0].speed > s[1].speed ? 0 : 1;
  const count = [0, 0];
  while (hp[0] > 0 && hp[1] > 0 && turns.length < 40) {
    const other = (1 - who) as 0 | 1;
    count[who]!++;
    const breath = count[who]! % 3 === 0;
    const damage = Math.max(1, Math.round(s[who].attack * (breath ? 1.6 : 1) * (0.8 + rand() * 0.4)));
    hp[other] = Math.max(0, hp[other] - damage);
    turns.push({ attacker: who, move: breath ? "breath" : "bite", damage, hp: [hp[0], hp[1]] });
    who = other;
  }
  const winner: 0 | 1 = hp[0] === hp[1] ? (s[0].speed >= s[1].speed ? 0 : 1) : hp[0] > hp[1] ? 0 : 1;
  return { winner, turns, fighters: [a, b] };
}

/** The rival tamer's dragon in a world: the same kind, near your dragon's level. */
export function rivalFor(species: number, yourLevel: number, seed: number): Fighter {
  const r = rng(seed ^ 0x5bd1e995)();
  const level = Math.min(MAX_LEVEL, Math.max(1, yourLevel + (r < 0.34 ? -1 : r < 0.67 ? 0 : 1)));
  return { species, level, owner: `${SPECIES[species]!.world} rival` };
}

/** Usernames: made up, 3–16 letters, numbers or _. Never a real name (the page says so). */
export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const MIN_PASSWORD = 6;
export const MAX_PASSWORD = 72;
