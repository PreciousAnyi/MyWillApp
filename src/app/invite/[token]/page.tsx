import { CheckCircle2, HeartHandshake, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { Wordmark } from "@/components/brand/logo";
import { Card } from "@/components/ui/card";
import { brand } from "@/config/brand";
import { firstName } from "@/lib/format";
import { getInvite } from "@/server/data/invites";
import { InviteAnswer } from "./invite-answer";

export const metadata: Metadata = {
  title: "Someone trusts you",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await getInvite(token);
  return (
    <div className="min-h-dvh px-4 pb-16 pt-8">
      <header className="mx-auto mb-8 flex max-w-xl justify-center">
        <Wordmark />
      </header>
      <main id="main" className="mx-auto max-w-xl space-y-6">
        {!invite ? (
          <Card className="p-6 text-center sm:p-8">
            <XCircle className="mx-auto size-10 text-muted" aria-hidden />
            <h1 className="mt-3 text-2xl font-semibold">This link is no longer active</h1>
            <p className="mt-2 text-[15px] text-muted">It may have expired, or a newer one was sent. Please ask the person who invited you to send it again.</p>
          </Card>
        ) : invite.status === "accepted" ? (
          <Card className="p-6 text-center sm:p-8">
            <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
            <h1 className="mt-3 text-2xl font-semibold">Thank you, {firstName(invite.trusteeName)}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">
              {invite.ownerName} knows they can count on you. There&apos;s nothing else to do. We&apos;ll only contact you if they stop responding to our check-ins.
            </p>
            <InviteAnswer token={token} answered="accepted" />
          </Card>
        ) : invite.status === "declined" ? (
          <Card className="p-6 text-center sm:p-8">
            <h1 className="text-2xl font-semibold">That&apos;s all right</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">We&apos;ve let {invite.ownerName} know, so they can choose someone else. Thank you for being honest.</p>
            <InviteAnswer token={token} answered="declined" />
          </Card>
        ) : (
          <>
            <Card className="space-y-5 p-6 sm:p-8">
              <span className="grid size-14 place-items-center rounded-full bg-primary-soft">
                <HeartHandshake className="size-7 text-primary-ink" aria-hidden />
              </span>
              <div>
                <h1 className="text-3xl font-semibold">{invite.ownerName} trusts you</h1>
                <p className="mt-2 text-[16px] leading-relaxed text-muted">
                  Hello {firstName(invite.trusteeName)}. {invite.ownerName} uses {brand.name} to make sure the people they love are looked after if anything happens to them, and they&apos;d like you to help.
                </p>
              </div>
              <div>
                <h2 className="text-lg font-semibold">What it means</h2>
                <ul className="mt-3 space-y-3 text-[15px] leading-relaxed">
                  <li>Every few months we ask {firstName(invite.ownerName)} if they&apos;re okay. While they answer, you won&apos;t hear from us.</li>
                  <li>If they stop answering, we&apos;ll ask you to try to reach them.</li>
                  <li>
                    If they really can&apos;t respond, you&apos;d answer a few questions they set and share a document or two.{" "}
                    {invite.role === "verifier" ? "You would only help confirm. You wouldn't see what they've recorded." : "After our team reviews it, you'd see what they left for you."}
                  </li>
                </ul>
              </div>
              <p className="rounded-xl bg-surface-2 p-4 text-[14px] leading-relaxed">
                There&apos;s nothing to pay and no account to create. We&apos;ll never ask you for money, passwords or bank details.
              </p>
              <InviteAnswer token={token} answered={null} />
            </Card>
            <LegalDisclaimer />
          </>
        )}
      </main>
    </div>
  );
}
