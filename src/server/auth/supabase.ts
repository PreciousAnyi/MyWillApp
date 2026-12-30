import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getEnv } from "@/env";
import { ACTIVE_COOKIE, activeCookieOptions, isSignInCookie } from "@/lib/session-policy";
import { authFetch } from "./fetch";

export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const env = getEnv();
  const cookieStore = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: { fetch: authFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, { ...options, httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production" }),
          );
          // Signing in (or a fresh token) opens the short window that the middleware checks.
          if (toSet.some(({ name, value }) => value && isSignInCookie(name))) cookieStore.set(ACTIVE_COOKIE, "1", activeCookieOptions);
        } catch {
          // Called from a Server Component: cookies are read-only there. Middleware refreshes them.
        }
      },
    },
  });
}

export { getSupabaseAdmin } from "./admin";
