import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FileText, MagnifyingGlass, MapPin, PencilSimple, Plus, Users, Warning } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { getPlan } from "@/config/plans";
import { daysBetween, formatNaira } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ASSET_CATEGORIES, categoryLabel } from "@/lib/validation";
import { requireOnboardedUser } from "@/server/auth/session";
import { assetSummary, listAssets } from "@/server/data/assets";
import { listBeneficiaries } from "@/server/data/trustees";
import { Amount } from "@/components/app/privacy";
import { STALE_AFTER_DAYS } from "@/lib/readiness";
import { DeleteAssetButton } from "./delete-asset-button";
import { ReviewAssetButton } from "./review-asset-button";

export const metadata: Metadata = { title: "Assets" };

export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { profile } = await requireOnboardedUser();
  const { q = "", category = "" } = await searchParams;
  const validCategory = ASSET_CATEGORIES.some((c) => c.value === category) ? category : "";
  const [assets, summary, beneficiaries] = await Promise.all([
    listAssets(profile.userId, { q, category: validCategory }),
    assetSummary(profile.userId),
    listBeneficiaries(profile.userId),
  ]);
  const nameOf = new Map(beneficiaries.map((b) => [b.id, b.fullName]));
  const plan = getPlan(profile.plan);
  const atLimit = plan.maxAssets !== null && summary.count >= plan.maxAssets;

  const chipHref = (c: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (c) p.set("category", c);
    const s = p.toString();
    return `/app/assets${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Your assets</h1>
          <p className="mt-1 text-[15px] text-muted">
            {summary.count} recorded{plan.maxAssets !== null ? ` of ${plan.maxAssets} on the ${plan.name} plan` : ""} · <Amount>{formatNaira(summary.totalNgn, { whole: true })}</Amount> estimated
          </p>
        </div>
        {atLimit ? (
          <ButtonLink href="/app/plans" variant="secondary">
            Upgrade to add more
          </ButtonLink>
        ) : (
          <ButtonLink href="/app/assets/new">
            <Plus className="size-5" aria-hidden /> Add asset
          </ButtonLink>
        )}
      </div>

      {summary.count === 0 ? (
        <EmptyState
          art="assets"
          title="Start with one thing"
          body="Your main bank account is a good first step. Just note the bank and branch, never your PIN or password."
          action={
            <ButtonLink href="/app/assets/new">
              <Plus className="size-5" aria-hidden /> Add your first asset
            </ButtonLink>
          }
        />
      ) : (
        <>
          <form role="search" action="/app/assets" className="relative">
            {validCategory && <input type="hidden" name="category" value={validCategory} />}
            <label htmlFor="asset-search" className="sr-only">
              Search assets
            </label>
            <MagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <Input id="asset-search" name="q" defaultValue={q} placeholder="Search by name, bank or place" className="pl-11" type="search" />
          </form>

          <nav aria-label="Filter by category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {[{ value: "", label: "All" }, ...ASSET_CATEGORIES].map((c) => {
              const active = validCategory === c.value;
              return (
                <Link
                  key={c.value || "all"}
                  href={chipHref(c.value)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition-colors duration-150",
                    active ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-text",
                  )}
                >
                  {c.label}
                </Link>
              );
            })}
          </nav>

          {assets.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-8 text-center text-muted">
              Nothing matches that search.{" "}
              <Link href="/app/assets" className="font-semibold text-primary-ink underline">
                Show everything
              </Link>
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {assets.map((a) => (
                <li key={a.id}>
                  <Card className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <Badge tone="primary">{categoryLabel(a.category)}</Badge>
                      {a.estimatedValueNgn !== null && <span className="font-semibold"><Amount>{formatNaira(a.estimatedValueNgn, { whole: true })}</Amount></span>}
                    </div>
                    <h2 className="mt-3 text-lg font-semibold">{a.name}</h2>
                    {a.institution && <p className="text-[15px] text-muted">{a.institution}</p>}
                    {a.identifierHint && <p className="mt-1 text-[14px] text-muted">{a.identifierHint}</p>}
                    {a.location && (
                      <p className="mt-1 flex items-center gap-1.5 text-[14px] text-muted">
                        <MapPin className="size-4" aria-hidden /> {a.location}
                      </p>
                    )}
                    {!a.sharing.all && <SharedWith names={a.sharing.trusteeIds.flatMap((id) => nameOf.get(id) ?? [])} />}
                    {a.docFileId && (
                      <a href={`/api/files/${a.docFileId}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-primary-ink underline-offset-4 hover:underline">
                        <FileText className="size-4" aria-hidden /> View document
                      </a>
                    )}
                    {daysBetween(a.reviewedAt, new Date()) > STALE_AFTER_DAYS && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-warning-soft py-1.5 pl-3 pr-1.5 text-[14px]">
                        <span className="font-medium text-warning-text">Is this still correct?</span>
                        <ReviewAssetButton id={a.id} name={a.name} />
                      </div>
                    )}
                    <div className="mt-auto flex gap-2 pt-4">
                      <ButtonLink href={`/app/assets/${a.id}/edit`} variant="secondary" size="sm" className="flex-1">
                        <PencilSimple className="size-4" aria-hidden /> Edit
                      </ButtonLink>
                      <DeleteAssetButton id={a.id} name={a.name} />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function SharedWith({ names }: { names: string[] }) {
  if (names.length === 0) {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-[14px] font-medium text-warning-text">
        <Warning className="size-4 shrink-0" aria-hidden /> Not shared with anyone. Edit to choose who gets it.
      </p>
    );
  }
  return (
    <p className="mt-2 flex items-center gap-1.5 text-[14px] text-muted">
      <Users className="size-4 shrink-0" aria-hidden /> Only for {names.join(", ")}
    </p>
  );
}
