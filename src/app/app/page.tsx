import { ArrowRight, Briefcase, CheckCircle2, Circle, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckinButton } from "@/components/app/checkin-button";
import { Card, Notice } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { getPlan } from "@/config/plans";
import { firstName, formatDate, formatNaira } from "@/lib/format";
import { requireOnboardedUser } from "@/server/auth/session";
import { assetSummary } from "@/server/data/assets";
import { listQuestions } from "@/server/data/securityQuestions";
import { listTrustees } from "@/server/data/trustees";
import { cycleTimes } from "@/server/engine/stateMachine";

export const metadata: Metadata = { title: "Home" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-NG", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(new Date()));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const { profile } = await requireOnboardedUser();
  const [summary, trustees, questions] = await Promise.all([assetSummary(profile.userId), listTrustees(profile.userId), listQuestions(profile.userId)]);
  const { cycleDueAt } = cycleTimes({ ...profile, intervalDays: profile.checkinIntervalDays });
  const plan = getPlan(profile.plan);

  const steps = [
    { done: summary.count > 0, label: "Add your first asset", href: "/app/assets/new" },
    { done: trustees.length > 0, label: "Choose someone you trust", href: "/app/trustees" },
    { done: questions.questions.length >= 3, label: "Set your security questions", href: "/app/verification" },
  ];
  const progress = (steps.filter((s) => s.done).length / steps.length) * 100;
  const extra = [{ done: Boolean(profile.phone), label: "Add your phone number", href: "/app/settings" }];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">
          {greeting()}
          {profile.fullName ? `, ${firstName(profile.fullName)}` : ""}
        </h1>
        <p className="mt-1 text-[15px] text-muted">Here&apos;s where things stand.</p>
      </div>

      {(profile.status === "reminding" || profile.status === "warning") && (
        <Notice tone="warning" title="We've been trying to reach you">
          Please tap &ldquo;I&apos;m okay&rdquo; below so we know you&apos;re fine.
          {profile.status === "warning" && " Your trusted people have been asked to check on you."}
        </Notice>
      )}
      {profile.status === "released" && (
        <Notice tone="danger" title="Your trusted people have been contacted">
          You didn&apos;t respond within your grace period, so verification has started. Tap &ldquo;I&apos;m okay&rdquo; now to cancel everything.
        </Notice>
      )}

      <Card className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Regular check-in</h2>
          <p className="mt-1 max-w-sm text-[15px] text-muted">Tap once to let us know you&apos;re well. It resets your timer.</p>
        </div>
        <CheckinButton nextDue={formatDate(cycleDueAt)} />
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard href="/app/assets" Icon={Briefcase} label="Assets recorded" value={String(summary.count)} />
        <SummaryCard href="/app/assets" Icon={Wallet} label="Estimated total" value={formatNaira(summary.totalNgn, { whole: true })} />
        <SummaryCard href="/app/trustees" Icon={Users} label="Trusted people" value={`${trustees.length} of ${plan.maxTrustees}`} />
      </div>

      <Card>
        <div className="flex items-center gap-5">
          <ProgressRing value={progress} label="Setup progress" />
          <div>
            <h2 className="text-xl font-semibold">{progress === 100 ? "You're all set" : "Finish setting up"}</h2>
            <p className="mt-1 text-[15px] text-muted">
              {progress === 100 ? "Your loved ones are in good hands. Keep your list up to date." : "A few steps make sure your loved ones can find everything."}
            </p>
          </div>
        </div>
        <ul className="mt-6 divide-y divide-border">
          {[...steps, ...extra].map((s) => (
            <li key={s.label}>
              <Link href={s.href} className="flex min-h-13 items-center gap-3 py-3 text-[15px] hover:text-primary-ink">
                {s.done ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Done" /> : <Circle className="size-5 shrink-0 text-muted" aria-label="Not done yet" />}
                <span className={s.done ? "text-muted line-through" : "font-medium"}>{s.label}</span>
                {!s.done && <ArrowRight className="ml-auto size-4 text-muted" aria-hidden />}
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <p className="text-[13px] text-muted">Last check-in: {formatDate(profile.lastCheckinAt)}</p>
    </div>
  );
}

function SummaryCard({ href, Icon, label, value }: { href: string; Icon: typeof Users; label: string; value: string }) {
  return (
    <Link href={href} className="rounded-2xl border border-border bg-surface p-5 shadow-card transition-colors duration-150 hover:border-primary/40">
      <Icon className="size-5 text-accent" aria-hidden />
      <p className="font-display mt-3 text-2xl font-semibold">{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </Link>
  );
}
