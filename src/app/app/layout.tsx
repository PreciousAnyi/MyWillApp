import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Server-side session check (middleware is only the first line of defence).
  const { profile } = await requireUser();
  return (
    <AppShell isAdmin={profile.role === "admin"} name={profile.fullName || profile.email}>
      {children}
    </AppShell>
  );
}
