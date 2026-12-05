CREATE TABLE "rbb_dragons" (
	"id" text PRIMARY KEY NOT NULL,
	"player_id" text NOT NULL,
	"species" integer NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"trained_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rbb_fights" (
	"id" text PRIMARY KEY NOT NULL,
	"from_player" text NOT NULL,
	"to_player" text NOT NULL,
	"from_dragon" integer NOT NULL,
	"to_dragon" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"winner" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rbb_login_fails" (
	"id" text PRIMARY KEY NOT NULL,
	"username_key" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rbb_players" (
	"id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"username_key" text NOT NULL,
	"password_hash" text NOT NULL,
	"silver" integer DEFAULT 50 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rbb_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"player_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rbb_dragons" ADD CONSTRAINT "rbb_dragons_player_id_rbb_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rbb_fights" ADD CONSTRAINT "rbb_fights_from_player_rbb_players_id_fk" FOREIGN KEY ("from_player") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rbb_fights" ADD CONSTRAINT "rbb_fights_to_player_rbb_players_id_fk" FOREIGN KEY ("to_player") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rbb_sessions" ADD CONSTRAINT "rbb_sessions_player_id_rbb_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."rbb_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rbb_dragons_player_species_idx" ON "rbb_dragons" USING btree ("player_id","species");--> statement-breakpoint
CREATE INDEX "rbb_fights_to_idx" ON "rbb_fights" USING btree ("to_player","status");--> statement-breakpoint
CREATE INDEX "rbb_fights_from_idx" ON "rbb_fights" USING btree ("from_player","created_at");--> statement-breakpoint
CREATE INDEX "rbb_login_fails_idx" ON "rbb_login_fails" USING btree ("username_key","at");--> statement-breakpoint
CREATE UNIQUE INDEX "rbb_players_username_key_idx" ON "rbb_players" USING btree ("username_key");--> statement-breakpoint
CREATE INDEX "rbb_players_created_idx" ON "rbb_players" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "rbb_sessions_player_idx" ON "rbb_sessions" USING btree ("player_id");