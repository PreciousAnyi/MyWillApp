import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/env";
import { authFetch } from "./fetch";

let admin: SupabaseClient | undefined;

/**
 * Service-role Supabase client. Server/CLI only: bypasses RLS and can manage users.
 * (Kept free of next/* imports so CLI scripts can use it.)
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!admin) {
    const env = getEnv();
    admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: authFetch },
    });
  }
  return admin;
}
