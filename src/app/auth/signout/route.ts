import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/env";
import { ACTIVE_COOKIE, activeCookieOptions } from "@/lib/session-policy";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { isSameOrigin } from "@/server/http";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  const idle = request.nextUrl.searchParams.has("idle");
  const res = NextResponse.redirect(new URL(idle ? "/login?idle=1" : "/login", getEnv().APP_URL), { status: 303 });
  res.cookies.set(ACTIVE_COOKIE, "", { ...activeCookieOptions, maxAge: 0 });
  return res;
}
