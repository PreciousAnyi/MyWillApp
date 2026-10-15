import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { audit } from "@/server/audit";
import { getSession } from "@/server/auth/session";
import { fileResponseHeaders, isUuid, readFileBytes } from "@/server/data/files";
import { getDb } from "@/server/db";
import { files } from "@/server/db/schema";
import { clientIpFrom } from "@/server/http";

/** Admins may view release EVIDENCE only (never asset documents). Every view is audited. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.profile.role !== "admin") return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404 });
  const file = await getDb().query.files.findFirst({ where: and(eq(files.id, id), eq(files.purpose, "evidence")) });
  if (!file) return new NextResponse("Not found", { status: 404 });
  await audit(`admin:${session.profile.userId}`, "admin:evidence_viewed", `user:${file.userId}`, { fileId: id }, clientIpFrom(req));
  const bytes = await readFileBytes(file);
  return new NextResponse(new Uint8Array(bytes), { headers: fileResponseHeaders(file) });
}
