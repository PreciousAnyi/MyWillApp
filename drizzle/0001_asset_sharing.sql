CREATE TABLE "asset_trustees" (
	"user_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"trustee_id" uuid NOT NULL,
	CONSTRAINT "asset_trustees_asset_id_trustee_id_pk" PRIMARY KEY("asset_id","trustee_id")
);
--> statement-breakpoint
ALTER TABLE "asset_trustees" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "shared_with_all" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "asset_trustees" ADD CONSTRAINT "asset_trustees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_trustees" ADD CONSTRAINT "asset_trustees_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_trustees" ADD CONSTRAINT "asset_trustees_trustee_id_trustees_id_fk" FOREIGN KEY ("trustee_id") REFERENCES "public"."trustees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_trustees_trustee_id_idx" ON "asset_trustees" USING btree ("trustee_id");