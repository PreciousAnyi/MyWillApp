import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireAdmin } from "@/server/auth/session";

export const metadata: Metadata = { title: { default: "Admin", template: "%s | MyWillApp admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-4 px-4 sm:px-6">
          <Link href="/admin" className="rounded-lg" aria-label="Admin home">
            <Wordmark />
          </Link>
          <nav aria-label="Admin" className="ml-auto flex items-center gap-1 text-[15px] font-medium">
            <Link href="/admin" className="rounded-lg px-3 py-2 hover:bg-surface-2">Requests</Link>
            <Link href="/admin/audit" className="rounded-lg px-3 py-2 hover:bg-surface-2">Audit log</Link>
            <Link href="/app" className="rounded-lg px-3 py-2 hover:bg-surface-2">App</Link>
            <ThemeToggle compact />
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
