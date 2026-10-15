import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { listAuditLog } from "@/server/data/account";

export const metadata: Metadata = { title: "Audit log" };

const PAGE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdmin();
  const page = Math.max(0, Number((await searchParams).page ?? 0) || 0);
  const rows = await listAuditLog(PAGE, page * PAGE);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Audit log</h1>
      <Card className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="border-b border-border text-[12px] uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-semibold">When</th>
              <th className="px-4 py-3 font-semibold">Actor</th>
              <th className="px-4 py-3 font-semibold">Action</th>
              <th className="px-4 py-3 font-semibold">Target</th>
              <th className="px-4 py-3 font-semibold">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono text-[12.5px]">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-4 py-2.5 font-sans text-muted">{formatDateTime(r.createdAt)}</td>
                <td className="px-4 py-2.5">{r.actor.slice(0, 22)}</td>
                <td className="px-4 py-2.5 font-semibold">{r.action}</td>
                <td className="px-4 py-2.5">{r.target?.slice(0, 22) ?? "—"}</td>
                <td className="max-w-xs truncate px-4 py-2.5 text-muted">{JSON.stringify(r.metadata)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex justify-between">
        {page > 0 ? <Link href={`/admin/audit?page=${page - 1}`} className="font-semibold text-primary-ink">← Newer</Link> : <span />}
        {rows.length === PAGE && <Link href={`/admin/audit?page=${page + 1}`} className="font-semibold text-primary-ink">Older →</Link>}
      </div>
    </div>
  );
}
