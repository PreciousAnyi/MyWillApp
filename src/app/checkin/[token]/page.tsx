import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { Card } from "@/components/ui/card";
import { Heartbeat } from "@/components/ui/icons";
import { looksLikeToken } from "@/server/crypto/tokens";
import { ConfirmCheckin } from "./confirm-checkin";

export const metadata: Metadata = { title: "Check in", robots: { index: false, follow: false } };

/**
 * The link only SHOWS a button; the check-in happens on tap (POST). Email security
 * scanners that pre-open links therefore can't use up the single-use token.
 */
export default async function CheckinLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pt-10">
      <Link href="/" aria-label="MyWillApp home" className="rounded-lg">
        <Wordmark />
      </Link>
      <main id="main" className="mt-8 w-full max-w-md">
        <Card className="p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-primary-soft">
            <Heartbeat className="size-8 text-primary-ink" aria-hidden />
          </span>
          {looksLikeToken(token) ? (
            <ConfirmCheckin token={token} />
          ) : (
            <>
              <h1 className="mt-4 text-2xl font-semibold">This link doesn&apos;t look right</h1>
              <p className="mt-2 text-[15px] text-muted">Please open the latest message from us, or log in and tap &ldquo;I&apos;m okay&rdquo;.</p>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
