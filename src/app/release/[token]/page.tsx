import type { Metadata } from "next";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { Wordmark } from "@/components/brand/logo";
import { Badge, Card, Notice } from "@/components/ui/card";
import { PrintButton } from "@/components/print-button";
import { Clock, EnvelopeSimple, FileText, Lock, MapPin, ShieldWarning, XCircle } from "@/components/ui/icons";
import { formatDate, formatNaira } from "@/lib/format";
import { WISH_FIELDS } from "@/lib/wishes";
import { categoryLabel } from "@/lib/validation";
import { audit } from "@/server/audit";
import { getClientIp } from "@/server/auth/session";
import { canViewInventory, getInventoryForBeneficiary, getVerificationQuestions, resolveReleaseToken, stepFor } from "@/server/data/releases";
import { EvidenceForm, VerifyForm } from "./release-forms";

export const metadata: Metadata = {
  title: "A message from a loved one",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function ReleasePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ctx = await resolveReleaseToken(token);
  const ip = await getClientIp();

  return (
    <div className="min-h-dvh px-4 pb-16 pt-8">
      <header className="mx-auto mb-8 flex max-w-2xl justify-center">
        <Wordmark />
      </header>
      <main id="main" className="mx-auto max-w-2xl space-y-6">
        {!ctx ? <InvalidLink /> : <ReleaseBody token={token} ip={ip} ctx={ctx} />}
      </main>
    </div>
  );
}

function InvalidLink() {
  return (
    <Card className="p-6 text-center sm:p-8">
      <XCircle className="mx-auto size-10 text-muted" aria-hidden />
      <h1 className="mt-3 text-2xl font-semibold">This link is no longer active</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        It may have expired, or the account owner has checked in, which cancels any verification. If you think this is a mistake, please contact our support team.
      </p>
    </Card>
  );
}

async function ReleaseBody({ token, ip, ctx }: { token: string; ip: string; ctx: NonNullable<Awaited<ReturnType<typeof resolveReleaseToken>>> }) {
  const step = stepFor(ctx);
  const owner = ctx.owner.fullName || "your loved one";
  const trustee = ctx.trustee.fullName.split(" ")[0];
  await audit(`trustee:${ctx.trustee.id}`, "release:page_viewed", `user:${ctx.owner.userId}`, { step }, ip);

  if (step === "approved" && canViewInventory(ctx)) {
    const inv = await getInventoryForBeneficiary(token, ip);
    if (!inv) return <InvalidLink />;
    return (
      <>
        <div>
          <h1 className="text-3xl font-semibold">What {owner} left for you</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            {owner} recorded where their assets are and how to claim them. We&apos;re so sorry for your loss. Please take your time.
          </p>
        </div>
        <LegalDisclaimer />
        <Notice tone="info">This page is read-only and private to you. Each visit is logged. Please don&apos;t share the link.{inv.openUntil && ` It stays open until ${formatDate(inv.openUntil)}, so save a copy.`}</Notice>
        <PrintButton />
        {inv.letters.map((l) => (
          <Card key={l.id} className="break-inside-avoid">
            <p className="flex items-center gap-2 text-[14px] font-medium text-primary-ink">
              <EnvelopeSimple className="size-4" aria-hidden /> {l.onlyYou ? `A letter only for you, ${trustee}` : "A letter for all of you"}
            </p>
            <h2 className="mt-2 text-2xl font-semibold">{l.title}</h2>
            <p className="mt-3 whitespace-pre-wrap break-words text-[16px] leading-[1.75]">{l.body}</p>
          </Card>
        ))}
        {inv.wishes && (
          <Card>
            <h2 className="text-xl font-semibold">{owner}&apos;s final wishes</h2>
            <dl className="mt-4 space-y-4">
              {WISH_FIELDS.filter((f) => inv.wishes![f.key].trim()).map((f) => (
                <div key={f.key} className="break-inside-avoid">
                  <dt className="text-[14px] font-semibold text-muted">{f.label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{inv.wishes![f.key]}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
        <h2 className="pt-2 text-2xl font-semibold">Assets</h2>
        {inv.assets.length === 0 ? (
          <Card>
            <p className="text-[15px] text-muted">{owner} didn&apos;t record any assets for you.</p>
          </Card>
        ) : (
          <ul className="space-y-4">
            {inv.assets.map((a) => (
              <li key={a.id} className="break-inside-avoid">
                <Card>
                  <div className="flex items-start justify-between gap-3">
                    <Badge tone="primary">{categoryLabel(a.category)}</Badge>
                    {a.estimatedValueNgn !== null && <span className="font-semibold">{formatNaira(a.estimatedValueNgn, { whole: true })}</span>}
                  </div>
                  <h3 className="mt-3 text-xl font-semibold">{a.name}</h3>
                  {a.institution && <p className="text-[15px] text-muted">{a.institution}</p>}
                  {a.identifierHint && <p className="mt-1 text-[15px]">{a.identifierHint}</p>}
                  {a.location && (
                    <p className="mt-1 flex items-center gap-1.5 text-[15px] text-muted">
                      <MapPin className="size-4" aria-hidden /> {a.location}
                    </p>
                  )}
                  {a.notes && (
                    <div className="mt-3 rounded-xl bg-surface-2 p-4 text-[15px] leading-relaxed whitespace-pre-wrap">
                      <p className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-muted">How to claim</p>
                      {a.notes}
                    </div>
                  )}
                  {a.docFileId && (
                    <a href={`/release/${token}/files/${a.docFileId}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary-ink underline-offset-4 hover:underline">
                      <FileText className="size-4" aria-hidden /> Download document
                    </a>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  if (step === "approved") {
    return (
      <Card className="p-6 text-center sm:p-8">
        <h1 className="text-2xl font-semibold">Thank you for helping</h1>
        <p className="mt-2 text-[15px] text-muted">The verification is complete. The people {owner} chose as beneficiaries can now view what was left for them.</p>
      </Card>
    );
  }

  if (step === "rejected") {
    return (
      <Card className="p-6 text-center sm:p-8">
        <h1 className="text-2xl font-semibold">We couldn&apos;t approve this request</h1>
        <p className="mt-2 text-[15px] text-muted">Our team reviewed the information and couldn&apos;t confirm it. Please contact support if you believe this is a mistake.</p>
      </Card>
    );
  }

  const intro = (
    <>
      <div>
        <h1 className="text-3xl font-semibold">Hello {trustee}</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-muted">
          {owner} named you as someone they trust on MyWillApp. They asked us to contact you if they stopped responding to our regular check-ins, and they haven&apos;t responded for the full period they chose. We&apos;re sorry to reach out with this.
        </p>
      </div>
      <LegalDisclaimer />
      <Notice tone="warning" icon={<ShieldWarning className="size-5 text-warning-text" aria-hidden />}>
        Every attempt on this page is logged, and {owner} is notified each time. If {owner} is alive and well, they can cancel this at any moment.
      </Notice>
    </>
  );

  if (step === "locked") {
    return (
      <>
        {intro}
        <Card className="p-6 text-center">
          <Lock className="mx-auto size-8 text-danger" aria-hidden />
          <h2 className="mt-3 text-xl font-semibold">Too many attempts</h2>
          <p className="mt-2 text-[15px] text-muted">For safety, this link is paused for 24 hours. Please speak with others who were close to {owner} about the answers before trying again.</p>
        </Card>
      </>
    );
  }

  if (step === "verify") {
    const { questions, hasPassphrase } = await getVerificationQuestions(ctx.owner.userId);
    return (
      <>
        {intro}
        <Card className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">Step 1 of 2</p>
          <h2 className="text-2xl font-semibold">Answer {owner}&apos;s questions</h2>
          <p className="text-[15px] text-muted">
            {questions.length > 0
              ? "Capital letters, spaces and punctuation don't matter. You can ask others who were close to them for help."
              : `${owner} didn't set security questions, so our team will review your documents extra carefully.`}
          </p>
          <VerifyForm token={token} questions={questions} hasPassphrase={hasPassphrase} attemptsUsed={ctx.confirmation?.attempts ?? 0} />
        </Card>
      </>
    );
  }

  if (step === "evidence") {
    return (
      <>
        {intro}
        <Card className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">Step 2 of 2</p>
          <h2 className="text-2xl font-semibold">Share supporting documents</h2>
          <p className="text-[15px] text-muted">
            Please upload a photo of {owner} and one of: a burial notice, death certificate or obituary. PDF, JPG or PNG, up to 5MB each. Only our review team will see these.
          </p>
          <EvidenceForm token={token} />
        </Card>
      </>
    );
  }

  const needsMore = ctx.request.requiredConfirmations > 1 && !ctx.request.readyForReviewAt;
  return (
    <Card className="p-6 text-center sm:p-8">
      <Clock className="mx-auto size-10 text-primary-ink" aria-hidden />
      <h1 className="mt-3 text-2xl font-semibold">Thank you, {trustee}</h1>
      {needsMore ? (
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          {owner} asked that at least two trusted people confirm. We&apos;ve contacted the others. Once another person completes these steps, our team will review everything. We review within 48 hours.
        </p>
      ) : (
        <p className="mt-2 text-[15px] leading-relaxed text-muted">Our team is reviewing the information. We review within 48 hours and will email you as soon as there&apos;s a decision.</p>
      )}
    </Card>
  );
}
