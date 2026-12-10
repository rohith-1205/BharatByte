ALTER TABLE "families" ADD COLUMN IF NOT EXISTS "email" text UNIQUE;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN IF NOT EXISTS "password_hash" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN IF NOT EXISTS "recovery_hash" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN IF NOT EXISTS "password_updated_at" timestamp with time zone;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "family_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL REFERENCES "families"("id") ON DELETE cascade,
	"token_hash" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"device_label" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "family_sessions_family_id_idx" ON "family_sessions" ("family_id");
