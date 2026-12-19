CREATE TABLE "chat_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"message_id" text NOT NULL,
	"rating" text NOT NULL,
	"reason" text,
	"note" text,
	"answer" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"staff_reply" text,
	"replied_by" text,
	"replied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_plan_joins" (
	"plan_id" text NOT NULL,
	"voter_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_plan_joins_plan_id_voter_id_pk" PRIMARY KEY("plan_id","voter_id")
);
--> statement-breakpoint
CREATE TABLE "shared_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"show_id" uuid NOT NULL,
	"seat_ids" jsonb NOT NULL,
	"seat_labels" jsonb NOT NULL,
	"session_id" text NOT NULL,
	"host" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watch_poll_votes" (
	"poll_id" text NOT NULL,
	"voter_id" text NOT NULL,
	"show_id" uuid NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watch_poll_votes_poll_id_voter_id_pk" PRIMARY KEY("poll_id","voter_id")
);
--> statement-breakpoint
CREATE TABLE "watch_polls" (
	"id" text PRIMARY KEY NOT NULL,
	"show_ids" jsonb NOT NULL,
	"title" text,
	"session_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closes_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat_feedback" ADD CONSTRAINT "chat_feedback_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_plan_joins" ADD CONSTRAINT "shared_plan_joins_plan_id_shared_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."shared_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_plans" ADD CONSTRAINT "shared_plans_show_id_shows_id_fk" FOREIGN KEY ("show_id") REFERENCES "public"."shows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watch_poll_votes" ADD CONSTRAINT "watch_poll_votes_poll_id_watch_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."watch_polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chat_feedback_message" ON "chat_feedback" USING btree ("conversation_id","message_id");--> statement-breakpoint
CREATE INDEX "chat_feedback_status" ON "chat_feedback" USING btree ("status","created_at");