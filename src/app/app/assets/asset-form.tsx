"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { NoSecretsWarning } from "@/components/brand/disclaimers";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FileText, Lock, UploadSimple, Users } from "@/components/ui/icons";
import { Field, fieldAria, Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-guard";
import { ASSET_CATEGORIES, assetSchema } from "@/lib/validation";
import type { AssetSharing } from "@/server/data/assets";
import { createAssetAction, updateAssetAction } from "../actions";

type Values = z.input<typeof assetSchema>;

const HINT_PLACEHOLDER: Record<string, string> = {
  bank_account: "e.g. Savings account, ends 4821, Ikeja branch",
  fintech_wallet: "e.g. Linked to phone number 0803…, last 4 digits only",
  investment: "e.g. CSCS account with Meristem, last 4 digits 7710",
  mutual_fund: "e.g. Target savings called “Kids school fees”",
  land: "e.g. Survey plan number or plot description",
  property: "e.g. 3-bedroom flat, Flat 4",
  vehicle: "e.g. Toyota Corolla, plate ends 21 KJA",
  business: "e.g. CAC registered business name",
  insurance_pension: "e.g. RSA with Stanbic IBTC Pensions, ends 9932",
  other: "e.g. Where it is and who to ask",
};

interface Props {
  assetId?: string;
  defaults?: Partial<Values>;
  existingDoc?: { id: string } | null;
  canUpload: boolean;
  beneficiaries: Array<{ id: string; fullName: string; relationship: string }>;
  sharing?: AssetSharing;
}

export function AssetForm({ assetId, defaults, existingDoc, canUpload, beneficiaries, sharing = { all: true } }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useActionTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [removeDoc, setRemoveDoc] = useState(false);
  const showSharing = beneficiaries.length >= 2 || !sharing.all;
  const [shareAll, setShareAll] = useState(sharing.all);
  const [chosen, setChosen] = useState<string[]>(sharing.all ? [] : sharing.trusteeIds);
  const [sharingError, setSharingError] = useState<string | null>(null);
  const sharingChanged = shareAll !== sharing.all || (!shareAll && chosen.join() !== (sharing.all ? "" : sharing.trusteeIds.join()));

  const { register, handleSubmit, watch, setError, formState: { errors, isDirty, isSubmitSuccessful } } = useForm<Values>({
    resolver: zodResolver(assetSchema),
    mode: "onBlur",
    defaultValues: { category: "bank_account", name: "", institution: "", identifierHint: "", estimatedValueNgn: "", location: "", notes: "", ...defaults },
  });
  useUnsavedChangesGuard((isDirty || Boolean(fileName) || sharingChanged) && !isSubmitSuccessful && !pending);
  const category = watch("category") ?? "other";

  const onSubmit = (values: Values) =>
    start(async () => {
      if (showSharing && !shareAll && chosen.length === 0) {
        setSharingError("Choose at least one person, or share with everyone.");
        return;
      }
      setSharingError(null);
      const form = new FormData();
      Object.entries(values).forEach(([k, v]) => form.set(k, v === undefined || v === null ? "" : String(v)));
      if (showSharing) {
        form.set("shareMode", shareAll ? "all" : "selected");
        if (!shareAll) chosen.forEach((id) => form.append("trusteeIds", id));
      }
      const file = fileRef.current?.files?.[0];
      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error("Files must be 5MB or smaller.");
          return;
        }
        form.set("document", file);
      }
      if (removeDoc) form.set("removeDocument", "1");
      const res = assetId ? await updateAssetAction(assetId, form) : await createAssetAction(form);
      if (!res.ok) {
        toast.error(res.error);
        const { sharing: sharingMsg, ...fieldErrors } = res.fieldErrors ?? {};
        if (sharingMsg) setSharingError(sharingMsg);
        Object.entries(fieldErrors).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
        return;
      }
      toast.success(res.message ?? "Saved.");
      router.push("/app/assets");
      router.refresh();
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <NoSecretsWarning />
      <Card className="space-y-5">
        <Field label="Category" htmlFor="category" error={errors.category?.message}>
          <Select {...fieldAria("category", errors.category?.message)} {...register("category")}>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Name" htmlFor="name" help="Something your loved ones will recognise." error={errors.name?.message}>
          <Input {...fieldAria("name", errors.name?.message, true)} placeholder="e.g. My GTBank savings" {...register("name")} />
        </Field>
        <Field label="Bank, platform or institution" htmlFor="institution" optional error={errors.institution?.message}>
          <Input {...fieldAria("institution", errors.institution?.message)} placeholder="e.g. GTBank, Opay, PiggyVest, Cowrywise, Bamboo" {...register("institution")} />
        </Field>
        <Field
          label="How to identify it"
          htmlFor="identifierHint"
          optional
          help="A hint only: phone number 0803…, or the last 4 digits. Never the full card or account number."
          error={errors.identifierHint?.message}
        >
          <Input {...fieldAria("identifierHint", errors.identifierHint?.message, true)} placeholder={HINT_PLACEHOLDER[category] ?? HINT_PLACEHOLDER.other} {...register("identifierHint")} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Estimated value (₦)" htmlFor="estimatedValueNgn" optional error={errors.estimatedValueNgn?.message}>
            <Input {...fieldAria("estimatedValueNgn", errors.estimatedValueNgn?.message)} inputMode="decimal" placeholder="e.g. 250000" {...register("estimatedValueNgn")} />
          </Field>
          <Field label="Location or address" htmlFor="location" optional error={errors.location?.message}>
            <Input {...fieldAria("location", errors.location?.message)} placeholder="e.g. Ibeju-Lekki, Lagos" {...register("location")} />
          </Field>
        </div>
        <Field
          label="How to claim it / notes for your loved ones"
          htmlFor="notes"
          optional
          help="Who to call, which office to visit, where the papers are kept. Encrypted before it's stored."
          error={errors.notes?.message}
        >
          <Textarea {...fieldAria("notes", errors.notes?.message, true)} rows={5} placeholder="e.g. Visit the Ikeja branch with my death certificate and your ID. The account officer is Mrs Bello." {...register("notes")} />
        </Field>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Supporting document</h2>
        <p className="mt-1 text-[14px] text-muted">A title deed, C of O, policy document or statement. PDF, JPG or PNG up to 5MB. Only you can download it.</p>
        {canUpload ? (
          <div className="mt-4 space-y-3">
            {existingDoc && !removeDoc && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 p-3 text-[14px]">
                <FileText className="size-5 text-primary-ink" aria-hidden />
                <a href={`/api/files/${existingDoc.id}`} className="font-semibold text-primary-ink underline-offset-4 hover:underline">
                  Current document
                </a>
                <button type="button" onClick={() => setRemoveDoc(true)} className="ml-auto min-h-11 rounded-lg px-3 font-semibold text-danger hover:bg-danger-soft">
                  Remove
                </button>
              </div>
            )}
            <label htmlFor="document" className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-[15px] hover:border-primary">
              <UploadSimple className="size-5 text-muted" aria-hidden />
              <span className="font-medium">{fileName ?? (existingDoc ? "Replace document" : "Choose a file")}</span>
            </label>
            <input
              ref={fileRef}
              id="document"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="sr-only"
              onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
            />
          </div>
        ) : (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-surface-2 p-3 text-[14px] text-muted">
            <Lock className="size-4" aria-hidden /> Document uploads are part of the Family plan.{" "}
            <Link href="/app/plans" className="font-semibold text-primary-ink underline">
              See plans
            </Link>
          </p>
        )}
      </Card>

      {showSharing && (
        <Card>
          <fieldset aria-describedby={sharingError ? "sharing-error" : undefined}>
            <legend className="flex items-center gap-2 text-lg font-semibold">
              <Users className="size-5 text-primary-ink" aria-hidden /> Who gets this asset?
            </legend>
            <p className="mt-1 text-[14px] text-muted">
              Only the people you choose will see this asset when access is released. Others won&apos;t know it exists.
            </p>
            <div className="mt-4 space-y-2">
              <ChoiceRow type="radio" name="shareMode" checked={shareAll} onChange={() => setShareAll(true)} label="All my beneficiaries" />
              <ChoiceRow type="radio" name="shareMode" checked={!shareAll} onChange={() => setShareAll(false)} label="Only the people I choose" />
            </div>
            {!shareAll && (
              <div className="mt-3 space-y-2 border-l-2 border-border pl-4">
                {beneficiaries.map((b) => (
                  <ChoiceRow
                    key={b.id}
                    type="checkbox"
                    checked={chosen.includes(b.id)}
                    onChange={(on) => {
                      setSharingError(null);
                      setChosen((prev) => (on ? [...prev, b.id] : prev.filter((x) => x !== b.id)));
                    }}
                    label={b.fullName}
                    hint={b.relationship}
                  />
                ))}
                {beneficiaries.length === 0 && <p className="text-[14px] text-muted">You have no beneficiaries yet. Add one on the Trusted people page.</p>}
              </div>
            )}
            {sharingError && (
              <p id="sharing-error" role="alert" className="mt-3 text-[14px] font-medium text-danger">
                {sharingError}
              </p>
            )}
          </fieldset>
        </Card>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={() => router.push("/app/assets")}>
          Cancel
        </Button>
        <Button type="submit" size="lg" loading={pending}>
          {assetId ? "Save changes" : "Save asset"}
        </Button>
      </div>
    </form>
  );
}

function ChoiceRow({
  type,
  name,
  checked,
  onChange,
  label,
  hint,
}: {
  type: "radio" | "checkbox";
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-1 text-[15px]">
      <input type={type} name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-primary" />
      <span className="font-medium">{label}</span>
      {hint && <span className="text-muted">· {hint}</span>}
    </label>
  );
}
