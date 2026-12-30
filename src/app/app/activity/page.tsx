import { AlertTriangle, Bell, KeyRound, Pencil, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/format";
import { requireOnboardedUser } from "@/server/auth/session";
import { listActivity } from "@/server/data/activity";

export const metadata: Metadata = { title: "Activity" };

const LABELS: Record<string, [string, LucideIcon, "warn"?]> = {
  "auth:login": ["You logged in", KeyRound],
  "auth:signup": ["You created your account", KeyRound],
  "auth:password_changed": ["You changed your password", KeyRound],
  "auth:password_reset": ["You reset your password", KeyRound],
  "auth:signout_all": ["You signed out everywhere", KeyRound],
  "auth:two_step_on": ["You turned on two-step sign-in", ShieldCheck],
  "auth:two_step_off": ["You turned off two-step sign-in", AlertTriangle, "warn"],
  "auth:two_step_failed": ["A wrong two-step code was entered", AlertTriangle, "warn"],
  "account:export": ["You downloaded your data", Pencil],
  "asset:create": ["You added an asset", Pencil],
  "asset:update": ["You changed an asset", Pencil],
  "asset:delete": ["You deleted an asset", Pencil],
  "letter:save": ["You saved a letter", Pencil],
  "letter:delete": ["You deleted a letter", Pencil],
  "wishes:save": ["You updated your final wishes", Pencil],
  "questions:save": ["You changed your security questions", KeyRound],
  "trustee:save": ["You saved a trusted person", Users],
  "trustee:delete": ["You removed a trusted person", Users],
  "trustee:invited": ["You asked someone to be your trusted person", Users],
  "trustee:accepted": ["{who} agreed to be your trusted person", Users],
  "trustee:declined": ["{who} said they can't be your trusted person", AlertTriangle, "warn"],
  "checkins:paused": ["You paused check-ins while away", Bell],
  "checkins:resumed": ["You resumed check-ins", Bell],
  "status:reminding": ["We started reminding you to check in", Bell],
  "status:warning": ["We asked your trusted people to check on you", AlertTriangle, "warn"],
  "status:released": ["Your trusted people were contacted", AlertTriangle, "warn"],
  "release:links_sent": ["We sent verification links to your trusted people", AlertTriangle, "warn"],
  "release:verified": ["{who} answered your security questions", ShieldCheck],
  "release:verify_failed": ["{who} answered your questions incorrectly", AlertTriangle, "warn"],
  "release:locked": ["{who} was locked out after too many wrong answers", AlertTriangle, "warn"],
  "release:evidence_submitted": ["{who} shared documents for review", ShieldCheck],
  "release:approved": ["Our team approved a release", ShieldCheck],
  "release:rejected": ["Our team turned down a release request", ShieldCheck],
  "release:cancelled": ["A release was cancelled because you checked in", ShieldCheck],
  "release:inventory_viewed": ["{who} viewed what you left for them", ShieldCheck],
  "release:document_downloaded": ["{who} downloaded a document", ShieldCheck],
  "plan:cancelled": ["You cancelled your plan", Pencil],
  "plan:ended": ["Your plan ended", Bell],
  "disclaimer:accepted": ["You confirmed MyWillApp is not a legal will", ShieldCheck],
};

export default async function ActivityPage() {
  const { profile } = await requireOnboardedUser();
  const items = (await listActivity(profile.userId)).filter((i) => LABELS[i.action]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Activity</h1>
        <p className="mt-1 max-w-xl text-[15px] text-muted">
          Everything important that has happened on your account. If you see something you didn&apos;t do, change your password and sign out everywhere in Settings.
        </p>
      </div>
      {items.length === 0 ? (
        <EmptyState art="shield" title="Nothing yet" body="Logins, changes and anything your trusted people do will be listed here." />
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-border">
            {items.map((i) => {
              const [label, Icon, warn] = LABELS[i.action]!;
              return (
                <li key={i.id} className="flex items-start gap-3 px-5 py-4 text-[15px]">
                  <Icon className={warn ? "mt-0.5 size-5 shrink-0 text-warning-text" : "mt-0.5 size-5 shrink-0 text-primary-ink"} aria-hidden />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
                    <span className="font-medium">{label.replace("{who}", i.who)}</span>
                    <span className="shrink-0 text-[14px] text-muted">{formatDateTime(i.at)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
