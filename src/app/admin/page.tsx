import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { listReleaseRequestsForAdmin } from "@/server/data/releases";

export const metadata: Metadata = { title: "Release requests" };

const TONE = { pending: "warning", approved: "success", rejected: "danger", cancelled: "neutral", expired: "neutral" } as const;

export default async function AdminHome() {
  await requireAdmin();
  const rows = await listReleaseRequestsForAdmin();
  const ready = rows.filter((r) => r.status === "pending" && r.readyForReviewAt);
  const waiting = rows.filter((r) => r.status === "pending" && !r.readyForReviewAt);
  const decided = rows.filter((r) => r.status !== "pending");

  const Table = ({ items }: { items: typeof rows }) => (
    <Card className="overflow-x-auto p-0 sm:p-0">
      <table className="w-full min-w-[560px] text-left text-[15px]">
        <thead className="border-b border-border text-[13px] uppercase tracking-wide text-muted">
          <tr>
            <th className="px-5 py-3 font-semibold">Owner</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Opened</th>
            <th className="px-5 py-3 font-semibold">Attempts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((r) => (
            <tr key={r.id} className="hover:bg-surface-2">
              <td className="px-5 py-3">
                <Link href={`/admin/requests/${r.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                  {r.ownerName || r.ownerEmail}
                </Link>
              </td>
              <td className="px-5 py-3">
                <Badge tone={TONE[r.status]}>{r.status === "pending" && r.readyForReviewAt ? "ready for review" : r.status}</Badge>
              </td>
              <td className="px-5 py-3 text-muted">{formatDateTime(r.createdAt)}</td>
              <td className="px-5 py-3 text-muted">{r.attempts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold">Release requests</h1>
        <p className="mt-1 text-[15px] text-muted">Promise to families: we review within 48 hours.</p>
      </div>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Ready for review ({ready.length})</h2>
        {ready.length ? <Table items={ready} /> : <EmptyState art="shield" title="Nothing to review" body="Requests appear here once enough trusted people have verified and uploaded evidence." />}
      </section>
      {waiting.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">In progress ({waiting.length})</h2>
          <Table items={waiting} />
        </section>
      )}
      {decided.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Closed</h2>
          <Table items={decided} />
        </section>
      )}
    </div>
  );
}
