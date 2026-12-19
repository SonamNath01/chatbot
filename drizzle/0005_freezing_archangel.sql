CREATE TABLE "brain_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"source" text NOT NULL,
	"payload" jsonb NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brain_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"period" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quality_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"day" text NOT NULL,
	"accuracy" smallint NOT NULL,
	"tone" smallint NOT NULL,
	"resolution" smallint NOT NULL,
	"overall" smallint NOT NULL,
	"judge" text NOT NULL,
	"notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "quality_scores" ADD CONSTRAINT "quality_scores_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "brain_drafts_key" ON "brain_drafts" USING btree ("key");--> statement-breakpoint
CREATE INDEX "brain_drafts_kind_status" ON "brain_drafts" USING btree ("kind","status");--> statement-breakpoint
CREATE UNIQUE INDEX "brain_reports_kind_period" ON "brain_reports" USING btree ("kind","period");--> statement-breakpoint
CREATE UNIQUE INDEX "quality_conv_day" ON "quality_scores" USING btree ("conversation_id","day");--> statement-breakpoint
CREATE INDEX "quality_day" ON "quality_scores" USING btree ("day");