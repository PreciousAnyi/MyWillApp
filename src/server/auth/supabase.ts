import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getEnv } from "@/env";

/**
 * Supabase client bound to the request's auth cookies (httpOnly, SameSite=Lax, Secure in prod).
 * Use only in Server Components, Server Actions and Route Handlers.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const env = getEnv();
  const cookieStore = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, { ...options, httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production" }),
          );
        } catch {
          // Called from a Server Component: cookies are read-only there. Middleware refreshes them.
        }
      },
    },
  });
}

export { getSupabaseAdmin } from "./admin";
