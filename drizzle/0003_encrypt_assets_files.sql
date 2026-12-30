ALTER TABLE "assets" ALTER COLUMN "category" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "assets" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "original_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "details_encrypted" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "name_encrypted" text;