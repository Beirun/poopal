CREATE TABLE "location_vote" (
	"location_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"value" smallint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "location_vote_location_id_user_id_pk" PRIMARY KEY("location_id","user_id"),
	CONSTRAINT "location_vote_value_check" CHECK ("location_vote"."value" in (-1, 1))
);
--> statement-breakpoint
ALTER TABLE "location_vote" ADD CONSTRAINT "location_vote_location_id_toilet_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."toilet_location"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_vote" ADD CONSTRAINT "location_vote_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "location_vote_user_idx" ON "location_vote" USING btree ("user_id");