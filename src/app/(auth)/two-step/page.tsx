import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { brand } from "@/config/brand";
import { safeNext } from "@/lib/safe-redirect";
import { getSession, needsSecondStep } from "@/server/auth/session";
import { TwoStepForm } from "./two-step-form";

export const metadata: Metadata = { title: "Enter your code", robots: { index: false } };

export default async function TwoStepPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (!(await needsSecondStep())) redirect((await getSession()) ? next : "/login");
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-3xl font-semibold">Enter your code</h1>
      <p className="mt-2 text-[15px] text-muted">Open your authenticator app and type the 6 numbers shown for {brand.name}.</p>
      <div className="mt-6">
        <TwoStepForm next={next} />
      </div>
      <p className="mt-6 text-[14px] leading-relaxed text-muted">
        Lost your phone? Write to{" "}
        <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-primary-ink underline">
          {brand.supportEmail}
        </a>
        . Until then, you can still check in from the links we send you.
      </p>
      <form action="/auth/signout" method="post" className="mt-2">
        <button type="submit" className="min-h-11 text-[14px] font-semibold text-muted hover:text-text">
          Log out
        </button>
      </form>
    </Card>
  );
}
