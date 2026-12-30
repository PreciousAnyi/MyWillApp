/**
 * How long a signed-in browser stays open to whoever is holding the phone.
 * The cookie is renewed by any visit to a signed-in page; when it runs out the middleware
 * drops the sign-in, so a stolen phone opens on the login page.
 */
export const ACTIVE_COOKIE = "mw_active";
export const ACTIVE_SECONDS = 15 * 60;
/** The page itself signs out sooner, with a minute's warning. */
export const IDLE_MS = 10 * 60 * 1000;
export const WARN_MS = 60 * 1000;

export const activeCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: ACTIVE_SECONDS,
};

/** Supabase keeps the sign-in in sb-*-auth-token cookies. The code verifier belongs to a sign-in still under way. */
export const isSignInCookie = (name: string) => name.startsWith("sb-") && !name.includes("code-verifier");
