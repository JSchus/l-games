ALTER TABLE "game_ideas" ADD COLUMN "status" text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_updates" ADD COLUMN "status" text DEFAULT 'new' NOT NULL;