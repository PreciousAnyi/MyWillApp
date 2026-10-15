import { NextResponse } from "next/server";
import { getSession } from "@/server/auth/session";
import { fileResponseHeaders, getOwnedFile, readFileBytes } from "@/server/data/files";

/** Owner-only download of a private file. Anyone else gets a 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  const file = await getOwnedFile(session.profile.userId, id);
  if (!file) return new NextResponse("Not found", { status: 404 });
  const bytes = await readFileBytes(file);
  return new NextResponse(new Uint8Array(bytes), { headers: fileResponseHeaders(file) });
}
