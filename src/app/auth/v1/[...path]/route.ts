import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Only for our own server (AUTH_INTERNAL_URL). Browsers need just these three steps of
 * Google sign-in and email links; everything else on the sign-in service stays private.
 */
const PUBLIC_PATHS = new Set(["authorize", "callback", "verify"]);

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const internal = process.env.AUTH_INTERNAL_URL;
  const path = (await params).path.join("/");
  if (!internal || !PUBLIC_PATHS.has(path)) return new NextResponse("Not found", { status: 404 });
  const res = await fetch(`${internal.replace(/\/$/, "")}/${path}${req.nextUrl.search}`, {
    redirect: "manual",
    headers: { "user-agent": req.headers.get("user-agent") ?? "", "x-forwarded-for": req.headers.get("x-real-ip") ?? "" },
    cache: "no-store",
  });
  const location = res.headers.get("location");
  if (location) return new NextResponse(null, { status: res.status, headers: { location, "Cache-Control": "no-store" } });
  return NextResponse.redirect(new URL("/login?error=link", process.env.APP_URL));
}
