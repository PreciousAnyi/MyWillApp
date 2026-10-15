import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { Wordmark } from "@/components/brand/logo";

export const metadata: Metadata = { title: "You're offline", robots: { index: false } };

export default function OfflinePage() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <Wordmark />
      <div className="mt-10 max-w-sm rounded-2xl border border-border bg-surface p-8 shadow-card">
        <WifiOff className="mx-auto size-10 text-muted" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">You&apos;re offline</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          To keep your information private, MyWillApp doesn&apos;t store your list on this phone. Please reconnect to continue.
        </p>
        <a href="/app" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 font-semibold text-primary-fg">
          Try again
        </a>
      </div>
    </main>
  );
}
