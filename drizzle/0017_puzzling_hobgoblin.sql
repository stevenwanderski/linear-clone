ALTER TABLE "invoice_lines" ALTER COLUMN "minutes" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_lines" ALTER COLUMN "rate_cents" DROP NOT NULL;