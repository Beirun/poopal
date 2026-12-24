CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE SEQUENCE "public"."entry_change_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "activity_record" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_record_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid,
	"uploader_id" text,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"position" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photo_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "photo_location_position_unique" UNIQUE("location_id","position"),
	CONSTRAINT "photo_position_check" CHECK ("photo"."position" between 0 and 4),
	CONSTRAINT "photo_size_check" CHECK ("photo"."size_bytes" > 0 and "photo"."size_bytes" <= 5242880),
	CONSTRAINT "photo_type_check" CHECK ("photo"."content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "poop_entry" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"logged_at" timestamp with time zone NOT NULL,
	"place_kind" text NOT NULL,
	"location_id" uuid,
	"deleted_at" timestamp with time zone,
	"change_seq" bigint DEFAULT nextval('entry_change_seq') NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "poop_entry_place_check" CHECK ("poop_entry"."place_kind" in ('home', 'unpinned', 'location')),
	CONSTRAINT "poop_entry_location_check" CHECK (("poop_entry"."place_kind" = 'location') = ("poop_entry"."location_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "toilet_location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"geom" geography(Point,4326) NOT NULL,
	"address_text" text NOT NULL,
	"has_bidet" boolean DEFAULT false NOT NULL,
	"floor_number" smallint,
	"nearby" text,
	"other_details" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "toilet_location_status_check" CHECK ("toilet_location"."status" in ('pending', 'approved', 'disapproved')),
	CONSTRAINT "toilet_location_decided_check" CHECK (("toilet_location"."status" = 'pending') = ("toilet_location"."decided_at" is null)),
	CONSTRAINT "toilet_location_floor_check" CHECK ("toilet_location"."floor_number" between -10 and 200),
	CONSTRAINT "toilet_location_address_check" CHECK (length(btrim("toilet_location"."address_text")) > 0),
	CONSTRAINT "toilet_location_nearby_check" CHECK (length("toilet_location"."nearby") <= 200),
	CONSTRAINT "toilet_location_details_check" CHECK (length("toilet_location"."other_details") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"role" text DEFAULT 'user',
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_record" ADD CONSTRAINT "activity_record_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_location_id_toilet_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."toilet_location"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_uploader_id_user_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poop_entry" ADD CONSTRAINT "poop_entry_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poop_entry" ADD CONSTRAINT "poop_entry_location_id_toilet_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."toilet_location"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "toilet_location" ADD CONSTRAINT "toilet_location_submitted_by_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "toilet_location" ADD CONSTRAINT "toilet_location_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_record_day_idx" ON "activity_record" USING btree ("day");--> statement-breakpoint
CREATE INDEX "poop_entry_user_seq_idx" ON "poop_entry" USING btree ("user_id","change_seq");--> statement-breakpoint
CREATE INDEX "poop_entry_location_idx" ON "poop_entry" USING btree ("location_id") WHERE "poop_entry"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "poop_entry_user_logged_idx" ON "poop_entry" USING btree ("user_id","logged_at");--> statement-breakpoint
CREATE INDEX "toilet_location_geom_idx" ON "toilet_location" USING gist ("geom") WHERE "toilet_location"."status" = 'approved';--> statement-breakpoint
CREATE INDEX "toilet_location_status_created_idx" ON "toilet_location" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "toilet_location_submitter_idx" ON "toilet_location" USING btree ("submitted_by","status");--> statement-breakpoint
CREATE INDEX "toilet_location_address_trgm_idx" ON "toilet_location" USING gin ("address_text" gin_trgm_ops) WHERE "toilet_location"."status" = 'approved';--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");