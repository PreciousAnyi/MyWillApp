import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-redirect";
import { audit } from "@/server/audit";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { clientIpFrom } from "@/server/http";

/** OAuth (Google) redirect target. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await audit(`user:${data.user.id}`, "auth:login", `user:${data.user.id}`, { method: "google" }, clientIpFrom(request));
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=oauth", url.origin));
}
