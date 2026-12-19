CREATE TABLE "sport_challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"sport" text NOT NULL,
	"from_player" text NOT NULL,
	"to_player" text NOT NULL,
	"from_tactic" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"winner" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sport_players" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"slot" integer NOT NULL,
	"position" text NOT NULL,
	"name" text NOT NULL,
	"rating" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sport_teams" (
	"id" text PRIMARY KEY NOT NULL,
	"player_id" text NOT NULL,
	"sport" text NOT NULL,
	"city" text NOT NULL,
	"mascot" text NOT NULL,
	"coins" integer DEFAULT 200 NOT NULL,
	"season" integer DEFAULT 1 NOT NULL,
	"stage" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"trophies" integer DEFAULT 0 NOT NULL,
	"market_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sport_challenges" ADD CONSTRAINT "sport_challenges_from_player_rbb_players_id_fk" FOREIGN KEY ("from_player") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sport_challenges" ADD CONSTRAINT "sport_challenges_to_player_rbb_players_id_fk" FOREIGN KEY ("to_player") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sport_players" ADD CONSTRAINT "sport_players_team_id_sport_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."sport_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sport_teams" ADD CONSTRAINT "sport_teams_player_id_rbb_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sport_challenges_to_idx" ON "sport_challenges" USING btree ("to_player","sport","status");--> statement-breakpoint
CREATE INDEX "sport_challenges_from_idx" ON "sport_challenges" USING btree ("from_player","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sport_players_team_slot_idx" ON "sport_players" USING btree ("team_id","slot");--> statement-breakpoint
CREATE UNIQUE INDEX "sport_teams_player_sport_idx" ON "sport_teams" USING btree ("player_id","sport");