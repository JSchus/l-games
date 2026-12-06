CREATE TABLE "game_updates" (
	"id" text PRIMARY KEY NOT NULL,
	"game" text NOT NULL,
	"kind" text NOT NULL,
	"directions" text NOT NULL,
	"device_id" text NOT NULL,
	"emailed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "game_updates_created_idx" ON "game_updates" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "game_updates_device_idx" ON "game_updates" USING btree ("device_id","created_at");