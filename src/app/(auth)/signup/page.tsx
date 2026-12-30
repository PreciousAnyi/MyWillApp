import type { Metadata } from "next";
import Link from "next/link";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { Card } from "@/components/ui/card";
import { googleSignInReady } from "@/server/capabilities";
import { GoogleButton, OrDivider } from "../google-button";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default function SignupPage() {
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-3xl font-semibold">Start your private notebook</h1>
      <p className="mt-2 text-[15px] text-muted">Free forever for one trusted person, one asset and one letter.</p>
      <LegalDisclaimer className="mt-5" />
      <div className="mt-6">
        {googleSignInReady() && (
          <>
            <GoogleButton next="/app/onboarding" label="Sign up with Google" />
            <p className="mt-2 text-center text-[13px] text-muted">You&apos;ll confirm the disclaimer on the next screen.</p>
            <OrDivider />
          </>
        )}
        <SignupForm />
      </div>
      <p className="mt-6 text-center text-[15px] text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-primary-ink underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </Card>
  );
}
