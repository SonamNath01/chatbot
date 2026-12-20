CREATE TABLE "stray_captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_payment_id" text NOT NULL,
	"provider_order_id" text NOT NULL,
	"source" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"provider_refund_id" text,
	"status" text DEFAULT 'processing' NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stray_captures_provider_payment_id_unique" UNIQUE("provider_payment_id")
);
