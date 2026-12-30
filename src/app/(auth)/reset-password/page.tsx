import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { needsSecondStep } from "@/server/auth/session";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/forgot-password");
  if (await needsSecondStep()) redirect("/two-step?next=/reset-password");
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-3xl font-semibold">Choose a new password</h1>
      <p className="mt-2 text-[15px] text-muted">Use at least 10 characters. A short sentence you&apos;ll remember works well.</p>
      <div className="mt-6">
        <ResetForm />
      </div>
    </Card>
  );
}
