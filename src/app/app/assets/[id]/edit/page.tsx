import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPlan } from "@/config/plans";
import type { AssetCategory } from "@/lib/validation";
import { requireOnboardedUser } from "@/server/auth/session";
import { getAsset } from "@/server/data/assets";
import { listBeneficiaries } from "@/server/data/trustees";
import { AssetForm } from "../../asset-form";
import { DeleteAssetButton } from "../../delete-asset-button";

export const metadata: Metadata = { title: "Edit asset" };

export default async function EditAssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireOnboardedUser();
  const { id } = await params;
  const [asset, beneficiaries] = await Promise.all([getAsset(profile.userId, id), listBeneficiaries(profile.userId)]);
  if (!asset) notFound();
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Edit asset</h1>
          <p className="mt-1 text-[15px] text-muted">{asset.name}</p>
        </div>
        <DeleteAssetButton id={asset.id} name={asset.name} redirectTo="/app/assets" />
      </div>
      <AssetForm
        assetId={asset.id}
        canUpload={getPlan(profile.plan).documentUploads}
        existingDoc={asset.docFileId ? { id: asset.docFileId } : null}
        beneficiaries={beneficiaries}
        sharing={asset.sharing}
        defaults={{
          category: asset.category as AssetCategory,
          name: asset.name,
          institution: asset.institution,
          identifierHint: asset.identifierHint,
          estimatedValueNgn: asset.estimatedValueNgn === null ? "" : String(asset.estimatedValueNgn),
          location: asset.location,
          notes: asset.notes,
        }}
      />
    </div>
  );
}
