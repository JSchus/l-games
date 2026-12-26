/**
 * The games, shown on the public /l-games page. Each game is a
 * folder of static files in public/{slug}/ with an index.html;
 * adding a game means adding its folder and one entry here.
 */
export type Game = {
  slug: string;
  title: string;
  blurb: string;
  emoji: string;
  /** When it was added (YYYY-MM-DD), newest shown first. */
  added: string;
};

export const GAMES: Game[] = [
  {
    slug: "cook-dynasty",
    title: "Cook Dynasty",
    blurb: "Grill, build and serve burgers before your customers get tired of waiting. Upgrade your restaurant!",
    emoji: "🍔",
    added: "2026-12-26",
  },
  {
    slug: "guard-the-bed",
    title: "Guard the Bed",
    blurb: "Build bridges, wall in your bed and break the other teams' beds. Last team standing wins!",
    emoji: "🛏️",
    added: "2026-12-24",
  },
  {
    slug: "gridiron-legends",
    title: "Gridiron Legends",
    blurb: "Build a football team, sign new players, win the Final and challenge your friends!",
    emoji: "🏈",
    added: "2026-12-19",
  },
  {
    slug: "goal-rush",
    title: "Goal Rush",
    blurb: "Build a soccer team, sign new players, win the Final and challenge your friends!",
    emoji: "⚽",
    added: "2026-12-19",
  },
  {
    slug: "raise-buy-battle",
    title: "Raise, Buy, Battle",
    blurb: "Raise 20 dragons in 20 worlds, buy eggs and dragon fruit with silver dollars, and battle your friends!",
    emoji: "🐉",
    added: "2026-12-05",
  },
  {
    slug: "the-game",
    title: "THE GAME",
    blurb: "Dig, build and craft in a giant block world. Survive the night, or build anything in Creative!",
    emoji: "⛏️",
    added: "2026-11-27",
  },
  {
    slug: "space-lane-shooter",
    title: "Space Lane Shooter",
    blurb: "Animal pilots vs. space bees, laser sharks and robo-chickens! Power-ups, bosses and upgrades.",
    emoji: "🚀",
    added: "2026-11-26",
  },
  {
    slug: "race-and-stream",
    title: "Race & Stream",
    blurb: "Race cars, beat arcade high scores, make videos and go live. Grow to 1 million subscribers!",
    emoji: "🏁",
    added: "2026-11-26",
  },
  {
    slug: "monster-packs",
    title: "Monster Packs",
    blurb: "Rip open packs, collect all 200 monsters, battle, and win 1 trillion coins.",
    emoji: "👾",
    added: "2026-11-08",
  },
];
