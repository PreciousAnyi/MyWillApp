import "server-only";
import type { User } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ensureProfile } from "../data/profiles";
import type { Profile } from "../db/schema";
import { createSupabaseServerClient } from "./supabase";

export interface SessionContext {
  user: User;
  profile: Profile;
}

/**
 * The authenticated user, verified with Supabase Auth on every request
 * (getUser() validates the JWT with the auth server, unlike getSession()).
 */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const profile = await ensureProfile({
    userId: data.user.id,
    email: data.user.email ?? "",
    fullName: (data.user.user_metadata?.full_name as string | undefined) ?? (data.user.user_metadata?.name as string | undefined) ?? "",
    disclaimerAcceptedAt: (data.user.user_metadata?.disclaimer_accepted_at as string | undefined) ?? null,
  });
  return { user: data.user, profile };
});

export async function requireUser(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Same as requireUser but also requires the "not a legal will" acknowledgment. */
export async function requireOnboardedUser(): Promise<SessionContext> {
  const session = await requireUser();
  if (!session.profile.disclaimerAcceptedAt) redirect("/app/onboarding");
  return session;
}

export async function requireAdmin(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  // 404 rather than 403 so the admin area isn't advertised.
  if (session.profile.role !== "admin") notFound();
  return session;
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export async function getUserAgent(): Promise<string> {
  return (await headers()).get("user-agent")?.slice(0, 200) ?? "";
}
