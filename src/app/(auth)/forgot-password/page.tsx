import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-3xl font-semibold">Forgot your password?</h1>
      <p className="mt-2 text-[15px] text-muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
      <div className="mt-6">
        <ForgotForm />
      </div>
      <p className="mt-6 text-center text-[15px] text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-semibold text-primary-ink underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </Card>
  );
}
