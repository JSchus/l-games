import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/** Real-money Monster Packs deals: one row per Stripe Checkout session. */
export const gamePurchases = pgTable(
  "game_purchases",
  {
    /** Stripe Checkout session id (cs_…). */
    id: text("id").primaryKey(),
    offer: text("offer").notNull(),
    cents: integer("cents").notNull(),
    /** What it gives, fixed when the checkout started. */
    grant: jsonb("grant").$type<{ packs: Record<string, number>; coins: number }>().notNull(),
    /** Random id the game keeps on the device; packs only go to that device. */
    deviceId: text("device_id").notNull(),
    /** Set once the payment is confirmed and the packs were handed out. */
    grantedAt: timestamp("granted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("game_purchases_device_idx").on(t.deviceId, t.offer)],
);
export type GamePurchase = typeof gamePurchases.$inferSelect;

/** Game ideas sent in from the "Create a new game" page, for a grown-up to review. */
export const gameIdeas = pgTable(
  "game_ideas",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    goal: text("goal").notNull(),
    challenge: text("challenge").notNull(),
    reward: text("reward").notNull(),
    title: text("title").notNull().default(""),
    description: text("description").notNull(),
    /** Random id the page keeps on the device (no names or accounts); used to stop floods. */
    deviceId: text("device_id").notNull(),
    /** Whether the review email went out. */
    emailed: boolean("emailed").notNull().default(false),
    /** Inbox status: new, planned, built or skipped. */
    status: text("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("game_ideas_created_idx").on(t.createdAt), index("game_ideas_device_idx").on(t.deviceId, t.createdAt)],
);
export type GameIdea = typeof gameIdeas.$inferSelect;

/** Raise, Buy, Battle players. No email or real names: a made-up username and a hashed password. */
export const rbbPlayers = pgTable(
  "rbb_players",
  {
    id: text("id").primaryKey(),
    /** As typed (for display); `usernameKey` is the lower-case copy that must be unique. */
    username: text("username").notNull(),
    usernameKey: text("username_key").notNull(),
    /** scrypt$<salt>$<hash>, never the password itself. */
    passwordHash: text("password_hash").notNull(),
    silver: integer("silver").notNull().default(50),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("rbb_players_username_key_idx").on(t.usernameKey), index("rbb_players_created_idx").on(t.createdAt)],
);
export type RbbPlayer = typeof rbbPlayers.$inferSelect;

/** Signed-in browsers: only a hash of each session token is stored. */
export const rbbSessions = pgTable(
  "rbb_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    playerId: text("player_id")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("rbb_sessions_player_idx").on(t.playerId)],
);

/** Each player's dragons: one per kind, growing by XP. */
export const rbbDragons = pgTable(
  "rbb_dragons",
  {
    id: text("id").primaryKey(),
    playerId: text("player_id")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    species: integer("species").notNull(),
    xp: integer("xp").notNull().default(0),
    /** Last free training, so training has a short wait between goes. */
    trainedAt: timestamp("trained_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("rbb_dragons_player_species_idx").on(t.playerId, t.species)],
);
export type RbbDragon = typeof rbbDragons.$inferSelect;

/** Fight requests between friends. The battle is worked out on the server when accepted. */
export const rbbFights = pgTable(
  "rbb_fights",
  {
    id: text("id").primaryKey(),
    fromPlayer: text("from_player")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    toPlayer: text("to_player")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    fromDragon: integer("from_dragon").notNull(),
    toDragon: integer("to_dragon"),
    /** pending, done, declined */
    status: text("status").notNull().default("pending"),
    /** The battle, for both players to watch. */
    result: jsonb("result"),
    winner: text("winner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("rbb_fights_to_idx").on(t.toPlayer, t.status), index("rbb_fights_from_idx").on(t.fromPlayer, t.createdAt)],
);
export type RbbFight = typeof rbbFights.$inferSelect;

/** Wrong passwords, to slow down guessing. */
export const rbbLoginFails = pgTable(
  "rbb_login_fails",
  {
    id: text("id").primaryKey(),
    usernameKey: text("username_key").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("rbb_login_fails_idx").on(t.usernameKey, t.at)],
);

/** Update and change requests for existing games, from the "Suggest an update" page. */
export const gameUpdates = pgTable(
  "game_updates",
  {
    id: text("id").primaryKey(),
    /** The game's slug, e.g. "monster-packs". */
    game: text("game").notNull(),
    kind: text("kind").notNull(),
    directions: text("directions").notNull(),
    /** Random id the page keeps on the device (no names or accounts); used to stop floods. */
    deviceId: text("device_id").notNull(),
    emailed: boolean("emailed").notNull().default(false),
    /** Inbox status: new, planned, built or skipped. */
    status: text("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("game_updates_created_idx").on(t.createdAt), index("game_updates_device_idx").on(t.deviceId, t.createdAt)],
);
export type GameUpdate = typeof gameUpdates.$inferSelect;

/** Goal Rush and Gridiron Legends teams: one per account per sport (accounts are the shared `rbb_players`). */
export const sportTeams = pgTable(
  "sport_teams",
  {
    id: text("id").primaryKey(),
    playerId: text("player_id")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    sport: text("sport").notNull(),
    /** Team name from two pick lists (never typed, so always friendly). */
    city: text("city").notNull(),
    mascot: text("mascot").notNull(),
    coins: integer("coins").notNull().default(200),
    season: integer("season").notNull().default(1),
    /** Next match in the season (0–7; 7 is the Final). */
    stage: integer("stage").notNull().default(0),
    wins: integer("wins").notNull().default(0),
    losses: integer("losses").notNull().default(0),
    trophies: integer("trophies").notNull().default(0),
    /** Bumped on every signing, so the market shows a fresh set. */
    marketVersion: integer("market_version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sport_teams_player_sport_idx").on(t.playerId, t.sport)],
);
export type SportTeam = typeof sportTeams.$inferSelect;

/** The players in a team: one row per starting slot. Names are made up. */
export const sportPlayers = pgTable(
  "sport_players",
  {
    id: text("id").primaryKey(),
    teamId: text("team_id")
      .notNull()
      .references(() => sportTeams.id, { onDelete: "cascade" }),
    slot: integer("slot").notNull(),
    position: text("position").notNull(),
    name: text("name").notNull(),
    rating: integer("rating").notNull(),
  },
  (t) => [uniqueIndex("sport_players_team_slot_idx").on(t.teamId, t.slot)],
);
export type SportPlayer = typeof sportPlayers.$inferSelect;

/** Challenges between friends in a sport. The match is played on the server when accepted. */
export const sportChallenges = pgTable(
  "sport_challenges",
  {
    id: text("id").primaryKey(),
    sport: text("sport").notNull(),
    fromPlayer: text("from_player")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    toPlayer: text("to_player")
      .notNull()
      .references(() => rbbPlayers.id, { onDelete: "cascade" }),
    fromTactic: text("from_tactic").notNull(),
    /** pending, done, declined */
    status: text("status").notNull().default("pending"),
    result: jsonb("result"),
    winner: text("winner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("sport_challenges_to_idx").on(t.toPlayer, t.sport, t.status), index("sport_challenges_from_idx").on(t.fromPlayer, t.createdAt)],
);
export type SportChallenge = typeof sportChallenges.$inferSelect;
