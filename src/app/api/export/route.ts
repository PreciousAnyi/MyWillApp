import { NextResponse } from "next/server";
import { audit } from "@/server/audit";
import { getSession } from "@/server/auth/session";
import { exportUserData } from "@/server/data/account";
import { clientIpFrom } from "@/server/http";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });
  const data = await exportUserData(session.profile.userId);
  await audit(`user:${session.profile.userId}`, "account:export", `user:${session.profile.userId}`, {}, clientIpFrom(req));
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mywillapp-export-${date}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
