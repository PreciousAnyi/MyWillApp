import { NextResponse } from "next/server";
import { getBeneficiaryFile } from "@/server/data/releases";
import { fileResponseHeaders, readFileBytes } from "@/server/data/files";
import { clientIpFrom } from "@/server/http";

/** Asset documents for an approved beneficiary only. Downloads are audited. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; fileId: string }> }) {
  const { token, fileId } = await params;
  const file = await getBeneficiaryFile(token, fileId, clientIpFrom(req));
  if (!file) return new NextResponse("Not found", { status: 404 });
  const bytes = await readFileBytes(file);
  return new NextResponse(new Uint8Array(bytes), {
    headers: { ...fileResponseHeaders(file), "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" },
  });
}
