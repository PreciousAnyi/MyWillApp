import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@/components/app/app-shell";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card } from "@/components/ui/card";
import { CaretRight, ClockCounterClockwise, CreditCard, Crown, DownloadSimple, EnvelopeSimple, HandHeart, Key, Laptop, ShieldCheck } from "@/components/ui/icons";
import { getPlan } from "@/config/plans";
import { formatDateTime } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { hasTwoStep, requireOnboardedUser } from "@/server/auth/session";
import { listAuthSessions } from "@/server/data/account";
import { TwoStepCard } from "./two-step-card";
import { ChangePasswordForm, DangerZone, ProfileForm, SignOutEverywhere } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

function describeAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "Device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${browser} on ${os}`;
}

export default async function SettingsPage() {
  const { profile, user } = await requireOnboardedUser();
  const sessions = await listAuthSessions(profile.userId);
  const hasPassword = user.app_metadata?.providers?.includes?.("email") ?? user.app_metadata?.provider === "email";

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Settings</h1>

      <Card className="p-0 sm:p-0">
        <ul className="divide-y divide-border">
          {[
            { href: "/app/letters", label: "Letters", Icon: EnvelopeSimple },
            { href: "/app/wishes", label: "Final wishes", Icon: HandHeart },
            { href: "/app/verification", label: "Security questions", Icon: Key },
            { href: "/app/card", label: "Wallet card", Icon: CreditCard },
            { href: "/app/activity", label: "Activity", Icon: ClockCounterClockwise },
            { href: "/app/plans", label: `Plan: ${getPlan(profile.plan).name}`, Icon: Crown },
            ...(profile.role === "admin" ? [{ href: "/admin", label: "Admin", Icon: ShieldCheck }] : []),
          ].map(({ href, label, Icon }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-14 items-center gap-3 px-5 text-[15px] font-medium hover:bg-surface-2">
                <Icon className="size-5 text-primary-ink" aria-hidden /> {label}
                <CaretRight className="ml-auto size-5 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Your profile</h2>
        <p className="text-[14px] text-muted">Signed in as {profile.email}</p>
        <ProfileForm fullName={profile.fullName} phone={profile.phone ? formatPhone(profile.phone) : ""} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Appearance</h2>
        <ThemeToggle />
      </Card>

      <TwoStepCard on={hasTwoStep(user)} />

      {hasPassword && (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Change password</h2>
          <ChangePasswordForm />
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Where you&apos;re signed in</h2>
        {sessions.length === 0 ? (
          <p className="text-[15px] text-muted">We couldn&apos;t load your sessions right now.</p>
        ) : (
          <ul className="divide-y divide-border">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3 text-[15px]">
                <Laptop className="size-5 text-muted" aria-hidden />
                <span className="font-medium">{describeAgent(s.userAgent)}</span>
                <span className="ml-auto text-[13px] text-muted">{formatDateTime(s.updatedAt ?? s.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
        <SignOutEverywhere />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Your data</h2>
        <p className="text-[15px] text-muted">Download everything you&apos;ve recorded as a JSON file.</p>
        <a href="/api/export" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 font-semibold hover:bg-surface-2" download>
          <DownloadSimple className="size-5" aria-hidden /> Export my data
        </a>
      </Card>

      <LegalDisclaimer />

      <DangerZone />

      <div className="lg:hidden">
        <SignOutButton className="w-full justify-center border border-border" />
      </div>
    </div>
  );
}
