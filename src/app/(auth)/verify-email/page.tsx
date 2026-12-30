import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EnvelopeSimpleOpen } from "@/components/ui/icons";
import { ResendButton } from "./resend-button";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <Card className="p-6 text-center sm:p-8">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-primary-soft">
        <EnvelopeSimpleOpen className="size-7 text-primary-ink" aria-hidden />
      </span>
      <h1 className="mt-4 text-3xl font-semibold">Check your inbox</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        We&apos;ve sent a confirmation link{email ? <> to <strong className="text-text">{email}</strong></> : null}. Tap it to finish setting up your account.
      </p>
      <p className="mt-2 text-[14px] text-muted">It can take a minute. Please check your spam or promotions folder too.</p>
      {email && <ResendButton email={email} />}
      <p className="mt-6 text-[15px] text-muted">
        Already confirmed?{" "}
        <Link href="/login" className="font-semibold text-primary-ink underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </Card>
  );
}
