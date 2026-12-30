import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, Notice } from "@/components/ui/card";
import { CheckCircle, Circle, FileText, Lock } from "@/components/ui/icons";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { getReleaseRequestForAdmin } from "@/server/data/releases";
import { DecisionForm } from "./decision-form";
import { ResendLinksButton } from "./resend-links-button";

export const metadata: Metadata = { title: "Review request" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const data = await getReleaseRequestForAdmin(id);
  if (!data) notFound();
  const { request, owner, trustees, evidence, hasQuestions } = data;
  const confirmed = trustees.filter((t) => t.confirmedAt).length;

  return (
    <div className="space-y-6">
      <Link href="/admin" className="text-[15px] font-semibold text-primary-ink underline-offset-4 hover:underline">
        ← All requests
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">{owner?.name || owner?.email}</h1>
        <Badge tone={request.status === "pending" ? "warning" : request.status === "approved" ? "success" : "neutral"}>{request.status}</Badge>
      </div>

      <Card className="grid gap-4 sm:grid-cols-2">
        <Info label="Owner email" value={owner?.email ?? "—"} />
        <Info label="Owner status" value={owner?.status ?? "—"} />
        <Info label="Last check-in" value={formatDateTime(owner?.lastCheckinAt)} />
        <Info label="Release opened" value={formatDateTime(request.createdAt)} />
        <Info label="Confirmations" value={`${confirmed} of ${request.requiredConfirmations} required`} />
        <Info label="Failed answer attempts" value={String(request.attempts)} />
      </Card>

      {!hasQuestions && (
        <Notice tone="warning" title="No security questions">
          The owner never set security questions, so identity rests on the evidence alone. Review with extra care.
        </Notice>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Trusted people</h2>
          {owner?.status === "released" && (request.status === "pending" || request.status === "approved") && <ResendLinksButton id={request.id} />}
        </div>
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-border">
            {trustees.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-[15px]">
                {t.confirmedAt ? <CheckCircle className="size-5 text-success" aria-label="Confirmed" /> : <Circle className="size-5 text-muted" aria-label="Not confirmed" />}
                <span className="font-semibold">{t.fullName}</span>
                <span className="text-muted">{t.relationship}</span>
                <Badge tone="neutral">{t.role}</Badge>
                <span className="ml-auto text-[13px] text-muted">
                  {t.lockedUntil && t.lockedUntil > new Date() ? (
                    <span className="inline-flex items-center gap-1 text-danger">
                      <Lock className="size-3.5" aria-hidden /> locked
                    </span>
                  ) : t.verifiedAt ? (
                    `verified ${formatDateTime(t.verifiedAt)}`
                  ) : (
                    "not verified"
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Evidence</h2>
        {evidence.length === 0 ? (
          <p className="text-muted">No evidence uploaded yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {evidence.map((f) => (
              <li key={f.id}>
                <a href={`/api/admin/files/${f.id}`} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:border-primary">
                  <FileText className="size-5 text-primary-ink" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
                  <span className="text-[13px] text-muted">by {trustees.find((t) => t.id === f.by)?.fullName.split(" ")[0] ?? "trustee"}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {request.status === "pending" ? (
        <DecisionForm id={request.id} ready={Boolean(request.readyForReviewAt)} />
      ) : (
        <Card>
          <h2 className="text-lg font-semibold">Decision</h2>
          <p className="mt-2 text-[15px]">{request.reviewerNote}</p>
          <p className="mt-1 text-[13px] text-muted">{formatDateTime(request.decidedAt)}</p>
        </Card>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 text-[15px]">{value}</p>
    </div>
  );
}
