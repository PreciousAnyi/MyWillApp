"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BellRinging, Briefcase, Crown, EnvelopeSimple, GearSix, HandHeart, House, Key, ShieldCheck, SignOut, Users } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { Wordmark } from "../brand/logo";
import { ThemeToggle } from "../theme-toggle";
import { IdleGuard } from "./idle-guard";
import { AmountsProvider, AmountsToggle, QuickExit } from "./privacy";

const NAV = [
  { href: "/app", label: "Home", Icon: House, exact: true, mobile: true },
  { href: "/app/assets", label: "Assets", Icon: Briefcase, mobile: true },
  { href: "/app/trustees", label: "Trusted people", short: "People", Icon: Users, mobile: true },
  { href: "/app/letters", label: "Letters", Icon: EnvelopeSimple },
  { href: "/app/wishes", label: "Final wishes", Icon: HandHeart },
  { href: "/app/checkins", label: "Check-ins", Icon: BellRinging, mobile: true },
  { href: "/app/verification", label: "Security questions", Icon: Key },
  { href: "/app/plans", label: "Plans", Icon: Crown },
  { href: "/app/settings", label: "Settings", short: "More", Icon: GearSix, mobile: true },
];

export function AppShell({ children, isAdmin, name }: { children: ReactNode; isAdmin: boolean; name: string }) {
  const pathname = usePathname();
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <AmountsProvider>
      <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-3">
          Skip to content
        </a>

        <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface px-4 py-5 lg:flex">
          <Link href="/app" className="mb-8 rounded-lg px-2" aria-label="MyWillApp home">
            <Wordmark />
          </Link>
          <nav aria-label="App" className="flex flex-1 flex-col gap-1">
            {NAV.map(({ href, label, Icon, exact }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href, exact) ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors duration-150",
                  isActive(href, exact) ? "bg-primary-soft font-semibold text-primary-ink" : "text-muted hover:bg-surface-2 hover:text-text",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            ))}
            {isAdmin && (
              <Link href="/admin" className="mt-2 flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-muted hover:bg-surface-2 hover:text-text">
                <ShieldCheck className="size-5" aria-hidden /> Admin
              </Link>
            )}
          </nav>
          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate px-3 text-sm text-muted">{name}</p>
              <ThemeToggle compact />
            </div>
            <div className="flex items-center justify-between">
              <SignOutButton />
              <div className="flex">
                <AmountsToggle />
                <QuickExit />
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur lg:hidden">
            <Link href="/app" aria-label="MyWillApp home" className="rounded-lg">
              <Wordmark className="scale-90 origin-left" />
            </Link>
            <div className="flex">
              <AmountsToggle />
              <QuickExit />
              <ThemeToggle compact />
            </div>
          </header>

          <main id="main" className="pb-safe mx-auto w-full max-w-4xl px-4 pt-6 sm:px-6 lg:pt-10">
            {children}
          </main>
        </div>

        <nav
          aria-label="App"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {NAV.filter((n) => n.mobile).map(({ href, label, short, Icon, exact }) => {
            const active = isActive(href, exact) || (href === "/app/settings" && (isActive("/app/verification") || isActive("/app/plans")));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold", active ? "text-primary-ink" : "text-muted")}
              >
                <Icon className="size-[22px]" aria-hidden />
                {short ?? label}
              </Link>
            );
          })}
        </nav>
        <IdleGuard />
      </div>
    </AmountsProvider>
  );
}

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post">
      <button type="submit" className={cn("flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-[15px] font-medium text-muted hover:bg-surface-2 hover:text-text", className)}>
        <SignOut className="size-5" aria-hidden /> Log out
      </button>
    </form>
  );
}
