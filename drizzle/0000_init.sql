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
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ask_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor" text,
	"question" text NOT NULL,
	"plan" jsonb,
	"outcome" text NOT NULL,
	"provider" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prev_hash" text,
	"hash" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "batches" (
	"id" text PRIMARY KEY NOT NULL,
	"program" text NOT NULL,
	"site_id" text NOT NULL,
	"course" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"capacity" integer NOT NULL,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" serial PRIMARY KEY NOT NULL,
	"n1_id" text NOT NULL,
	"program" text NOT NULL,
	"batch_id" text,
	"site_id" text,
	"source_record_id" integer,
	"ref" text NOT NULL,
	"course" text,
	"status" text NOT NULL,
	"started_on" date,
	"ended_on" date,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"n1_id" text NOT NULL,
	"program" text,
	"type" text NOT NULL,
	"occurred_on" date NOT NULL,
	"title" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_record_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"portal" text NOT NULL,
	"file_name" text NOT NULL,
	"channel" text NOT NULL,
	"rows_total" integer NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"mapping" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text NOT NULL,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_record_id" integer NOT NULL,
	"candidate_n1" text NOT NULL,
	"provisional_n1" text,
	"score" real NOT NULL,
	"breakdown" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"n1_id" text NOT NULL,
	"outreach_id" integer,
	"channel" text NOT NULL,
	"to_address" text NOT NULL,
	"subject" text,
	"body" text NOT NULL,
	"status" text NOT NULL,
	"provider" text NOT NULL,
	"error" text,
	"sent_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outreach" (
	"id" serial PRIMARY KEY NOT NULL,
	"n1_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"kind" text NOT NULL,
	"owner_program" text NOT NULL,
	"target_program" text,
	"reason" text NOT NULL,
	"priority" integer DEFAULT 2 NOT NULL,
	"suggested_batch_id" text,
	"status" text DEFAULT 'open' NOT NULL,
	"note" text,
	"last_contacted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "persons" (
	"n1_id" text PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"gender" text,
	"dob" date,
	"dob_quality" text,
	"phone" text,
	"guardian_name" text,
	"guardian_phone" text,
	"email" text,
	"district" text,
	"city" text,
	"pincode" text,
	"education_level" text,
	"education_status" text,
	"degree" text,
	"passout_year" integer,
	"institution" text,
	"disability" boolean DEFAULT false NOT NULL,
	"contact_as_of" date,
	"consent_referral" boolean DEFAULT true NOT NULL,
	"consent_guardian" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"merged_into" text,
	"name_key" text,
	"first_key" text,
	"phonetic_key" text,
	"birth_year" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"portal_name" text NOT NULL,
	"portal_id_example" text NOT NULL,
	"stage" integer NOT NULL,
	"color" text NOT NULL,
	"eligibility" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"impersonated_by" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"district" text,
	"city" text,
	"program" text
);
--> statement-breakpoint
CREATE TABLE "source_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"portal" text NOT NULL,
	"portal_record_id" text NOT NULL,
	"n1_id" text,
	"import_run_id" integer,
	"channel" text NOT NULL,
	"raw" jsonb NOT NULL,
	"norm" jsonb NOT NULL,
	"match_score" real,
	"match_rule" text,
	"row_hash" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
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
	"role" text,
	"banned" boolean,
	"ban_reason" text,
	"ban_expires" timestamp,
	"program" text,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batches_program_idx" ON "batches" USING btree ("program");--> statement-breakpoint
CREATE UNIQUE INDEX "enrollments_program_ref_uq" ON "enrollments" USING btree ("program","ref");--> statement-breakpoint
CREATE INDEX "enrollments_n1_idx" ON "enrollments" USING btree ("n1_id");--> statement-breakpoint
CREATE INDEX "enrollments_program_idx" ON "enrollments" USING btree ("program","status");--> statement-breakpoint
CREATE INDEX "enrollments_batch_idx" ON "enrollments" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "events_n1_idx" ON "events" USING btree ("n1_id","occurred_on");--> statement-breakpoint
CREATE INDEX "match_reviews_status_idx" ON "match_reviews" USING btree ("status");--> statement-breakpoint
CREATE INDEX "messages_n1_idx" ON "messages" USING btree ("n1_id");--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_person_rule_uq" ON "outreach" USING btree ("n1_id","rule_id");--> statement-breakpoint
CREATE INDEX "outreach_owner_idx" ON "outreach" USING btree ("owner_program","status");--> statement-breakpoint
CREATE INDEX "persons_phone_idx" ON "persons" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "persons_gphone_idx" ON "persons" USING btree ("guardian_phone");--> statement-breakpoint
CREATE INDEX "persons_dob_idx" ON "persons" USING btree ("dob");--> statement-breakpoint
CREATE INDEX "persons_phonetic_idx" ON "persons" USING btree ("phonetic_key","birth_year");--> statement-breakpoint
CREATE INDEX "persons_name_key_idx" ON "persons" USING btree ("name_key");--> statement-breakpoint
CREATE INDEX "persons_status_idx" ON "persons" USING btree ("status");--> statement-breakpoint
CREATE INDEX "sites_kind_idx" ON "sites" USING btree ("kind");--> statement-breakpoint
CREATE UNIQUE INDEX "source_records_portal_id_uq" ON "source_records" USING btree ("portal","portal_record_id");--> statement-breakpoint
CREATE INDEX "source_records_n1_idx" ON "source_records" USING btree ("n1_id");