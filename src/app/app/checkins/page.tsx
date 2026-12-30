import type { Metadata } from "next";
import { CheckinButton } from "@/components/app/checkin-button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChatCircleText, DeviceMobile, EnvelopeSimple, LinkSimple } from "@/components/ui/icons";
import { getPlan, type Channel } from "@/config/plans";
import { addDays, formatDate, formatDateTime } from "@/lib/format";
import { MAX_PAUSE_DAYS } from "@/lib/validation";
import { getCapabilities } from "@/server/capabilities";
import { requireOnboardedUser } from "@/server/auth/session";
import { listCheckins } from "@/server/data/checkins";
import { cycleTimes } from "@/server/engine/stateMachine";
import { PauseCard } from "./pause-card";
import { CheckinSettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Check-ins" };

const SOURCE: Record<string, { label: string; Icon: typeof EnvelopeSimple }> = {
  app: { label: "In the app", Icon: DeviceMobile },
  email_link: { label: "Email link", Icon: EnvelopeSimple },
  sms_link: { label: "SMS link", Icon: ChatCircleText },
  whatsapp_link: { label: "WhatsApp link", Icon: LinkSimple },
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export default async function CheckinsPage() {
  const { profile } = await requireOnboardedUser();
  const history = await listCheckins(profile.userId, 30);
  const { cycleDueAt, graceEndsAt } = cycleTimes({ ...profile, intervalDays: profile.checkinIntervalDays });
  const plan = getPlan(profile.plan);
  const caps = getCapabilities();
  const now = new Date();
  const paused = profile.pausedUntil && profile.pausedUntil > now ? profile.pausedUntil : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Check-ins</h1>
        <p className="mt-1 max-w-xl text-[15px] text-muted">
          We&apos;ll ask how you are on a schedule you choose. If you don&apos;t respond by <strong className="text-text">{formatDate(graceEndsAt)}</strong>, your trusted people will be contacted.
        </p>
      </div>

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[15px] text-muted">Checking in early is always fine.</p>
        <CheckinButton nextDue={formatDate(cycleDueAt)} />
      </Card>

      <CheckinSettingsForm
        intervalDays={profile.checkinIntervalDays}
        graceDays={profile.graceDays}
        channels={profile.channels as Channel[]}
        allowedChannels={plan.channels}
        hasPhone={Boolean(profile.phone)}
        live={{ sms: caps.sms, whatsapp: caps.whatsapp }}
      />

      <PauseCard pausedUntil={paused ? formatDate(paused) : null} min={isoDay(addDays(now, 1))} max={isoDay(addDays(now, MAX_PAUSE_DAYS))} />

      <section aria-labelledby="history">
        <h2 id="history" className="mb-3 text-xl font-semibold">
          History
        </h2>
        {history.length === 0 ? (
          <EmptyState art="checkins" title="No check-ins yet" body="Your first one will appear here. Tap “I'm okay” any time." />
        ) : (
          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-border">
              {history.map((c) => {
                const s = SOURCE[c.source] ?? SOURCE.app!;
                return (
                  <li key={c.id} className="flex items-center gap-3 px-5 py-4 text-[15px]">
                    <s.Icon className="size-5 text-primary-ink" aria-hidden />
                    <span className="font-medium">{s.label}</span>
                    <span className="ml-auto text-muted">{formatDateTime(c.createdAt)}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
