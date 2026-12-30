import type { Metadata } from "next";
import { PrintButton } from "@/components/print-button";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/card";
import { Phone } from "@/components/ui/icons";
import { formatPhone } from "@/lib/phone";
import { requireOnboardedUser } from "@/server/auth/session";
import { listTrustees } from "@/server/data/trustees";

export const metadata: Metadata = { title: "Wallet card" };

export default async function CardPage() {
  const { profile } = await requireOnboardedUser();
  const people = await listTrustees(profile.userId);
  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="text-3xl font-semibold sm:text-4xl">Wallet card</h1>
        <p className="mt-1 max-w-xl text-[15px] text-muted">
          Print this and keep it in your wallet, or with your papers at home. It tells whoever finds it who to call. It doesn&apos;t mention MyWillApp or anything you own, so it gives nothing away if your wallet is stolen.
        </p>
      </div>

      {people.length === 0 ? (
        <Notice tone="warning" title="Add a trusted person first">
          The card lists the people to call, so it needs at least one.
          <div className="mt-3">
            <ButtonLink href="/app/trustees" size="sm">
              Add a trusted person
            </ButtonLink>
          </div>
        </Notice>
      ) : (
        <>
          <section aria-label="Your wallet card" className="w-full max-w-md rounded-2xl border-2 border-[#1b0f11] bg-white p-6 text-[#1b0f11] shadow-card">
            <p className="text-[13px] font-semibold uppercase tracking-wide">In an emergency</p>
            <p className="mt-1 text-2xl font-semibold leading-tight">{profile.fullName || "My name:"}</p>
            <p className="mt-3 text-[14px] leading-relaxed">Please call:</p>
            <ul className="mt-3 space-y-2">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-[15px]">
                  <Phone className="size-4 shrink-0" aria-hidden />
                  <span>
                    <strong>{p.fullName}</strong> ({p.relationship}) <span className="whitespace-nowrap">{formatPhone(p.phoneE164)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <PrintButton label="Print the card" />
        </>
      )}
    </div>
  );
}
