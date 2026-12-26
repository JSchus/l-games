/**
 * "Suggest an update": the kinds of change a player can ask for in an existing
 * game, a design tip for each, and ready-made suggestions per game. Shared by
 * the page and the server (the form check is in update-schema.ts).
 */
export type UpdateKind = { id: string; label: string; emoji: string; tip: string };

export const UPDATE_KINDS: UpdateKind[] = [
  { id: "new", label: "Add something new", emoji: "✨", tip: "New things work best when they fit the game: say what it is, where it shows up, and what the player does with it." },
  { id: "harder", label: "Make it harder", emoji: "🔥", tip: "Harder should feel fair. Add a new challenge slowly, and give players a way to learn it." },
  { id: "easier", label: "Make it easier", emoji: "🌈", tip: "Say exactly which part is too hard. Often a little help (more time, an extra life) is enough." },
  { id: "rewards", label: "Better rewards", emoji: "🎁", tip: "Rewards are fun when there's something exciting to spend them on. Say what you earn and what it's for." },
  { id: "looks", label: "Change how it looks or sounds", emoji: "🎨", tip: "Describe the colours, pictures or sounds you imagine, and which screen they go on." },
  { id: "controls", label: "Make it easier to play", emoji: "🕹️", tip: "Say which button or move is awkward, and on what (phone, tablet or computer)." },
  { id: "fix", label: "Fix something broken", emoji: "🔧", tip: "Great bug reports say three things: what you did, what happened, and what you expected to happen." },
  { id: "other", label: "Something else", emoji: "💡", tip: "Explain your idea step by step, as if you're telling a friend who has never played." },
];

/** Ready-made ideas for each game: tapping one fills in the directions box, ready to change. */
export const SUGGESTIONS: Record<string, string[]> = {
  "goal-rush": [
    "Let me pick which players start and who sits on the bench.",
    "Add a cup competition with knockout rounds.",
    "Add special skills for star players, like a curving free kick.",
    "Let me choose my team's kit colours and badge.",
    "Add a weekly league table with my friends' teams.",
  ],
  "gridiron-legends": [
    "Let me call plays during the game, like a pass or a run.",
    "Add a playoff bracket with more teams.",
    "Add special skills for star players, like a super-fast receiver.",
    "Let me choose my team's helmet colours and logo.",
    "Add a leaderboard of the best teams among my friends.",
  ],
  "raise-buy-battle": [
    "Let me pick a special move during battles instead of the dragons just biting.",
    "Add a dragon shop with hats and armor that make dragons stronger.",
    "Give a daily reward of silver dollars for signing in every day.",
    "Add a leaderboard of the best dragon tamers.",
    "Add a second dragon to each world, so there are more to collect.",
  ],
  "cook-dynasty": [
    "Add a new food to the menu, like tacos or milkshakes.",
    "Add a new upgrade for the restaurant.",
    "Add a VIP customer who pays extra but is in a hurry.",
    "Add a new restaurant to unlock, like a pizza place or a food truck.",
    "Add helpers you can hire who cook for you.",
  ],
  "guard-the-bed": [
    "Add a new thing for the Brick Badger to sell, like glass or bouncy blocks.",
    "Add a new effect for the Potion Owl, like a higher jump or a shield.",
    "Add a new island layout with more islands in the middle.",
    "Add a new character to unlock with its own power.",
    "Add teams of 2, so a computer friend plays on your side.",
  ],
  "the-game": [
    "Add new blocks to build with, like glass, bricks or glowing lamps.",
    "Add a new creature that comes out at night.",
    "Add a new land to explore, like a jungle or a volcano.",
    "Add new tools or armor to craft.",
    "Add a pet that follows you around.",
  ],
  "space-lane-shooter": [
    "Add a new animal pilot with its own special power.",
    "Add a new boss with a different attack.",
    "Add a new power-up, like a magnet that pulls in stars.",
    "Add a new enemy that moves in a different way.",
    "Add an endless mode that keeps going until you lose.",
  ],
  "race-and-stream": [
    "Add a new race track with jumps or shortcuts.",
    "Add a new car to buy in the shop.",
    "Add a new arcade game on the in-game PC.",
    "Let two players race each other on the same screen.",
    "Add a big live-stream party when you hit a subscriber milestone.",
  ],
  "monster-packs": [
    "Monsters level up and get stronger when they win battles.",
    "Give each monster a special move in battles.",
    "Add a Boss Tower: climb floors of harder and harder bosses.",
    "Add quests and achievements that give coins.",
    "Add a daily login streak with a bigger reward each day.",
    "Add a mini-game where you whack monsters to earn coins.",
  ],
};

/** Questions that help write clear directions, shown next to the box. */
export const DIRECTION_PROMPTS = [
  "What should change?",
  "Where in the game does it happen?",
  "What should happen when the player does it?",
  "Why will it make the game more fun?",
];

export function updateKind(id: string): UpdateKind | undefined {
  return UPDATE_KINDS.find((k) => k.id === id);
}

export const MAX_DIRECTIONS = 1000;
/** Flood limits, like the idea box: per device, and for everyone together. */
export const UPDATES_PER_DEVICE_PER_HOUR = 5;
export const UPDATES_ALL_PER_HOUR = 30;
