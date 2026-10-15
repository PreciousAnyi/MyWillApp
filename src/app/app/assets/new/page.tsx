import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPlan } from "@/config/plans";
import { requireOnboardedUser } from "@/server/auth/session";
import { assetSummary } from "@/server/data/assets";
import { AssetForm } from "../asset-form";

export const metadata: Metadata = { title: "Add an asset" };

export default async function NewAssetPage() {
  const { profile } = await requireOnboardedUser();
  const plan = getPlan(profile.plan);
  const { count } = await assetSummary(profile.userId);
  if (plan.maxAssets !== null && count >= plan.maxAssets) redirect("/app/plans");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Add an asset</h1>
        <p className="mt-1 text-[15px] text-muted">Write it the way you&apos;d explain it to your family.</p>
      </div>
      <AssetForm canUpload={plan.documentUploads} />
    </div>
  );
}
