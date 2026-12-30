import { createServerClient } from "@supabase/ssr";
import { ACTIVE_COOKIE, activeCookieOptions, isSignInCookie } from "@/lib/session-policy";
import { authFetch } from "@/server/auth/fetch";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = [/^\/app(\/|$)/, /^\/admin(\/|$)/];
const AUTH_PAGES = [/^\/login$/, /^\/signup$/];

function buildCsp(nonce: string): string {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${supabase}`.trim(),
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' https://accounts.google.com ${supabase}`.trim(),
    "manifest-src 'none'",
    "worker-src 'none'",
    ...((process.env.APP_URL ?? "").startsWith("https:") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export async function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const path = request.nextUrl.pathname;

  // Nobody has used this sign-in for a while: forget it before anything else can see it.
  const stale = request.cookies.has(ACTIVE_COOKIE) ? [] : request.cookies.getAll().map((c) => c.name).filter(isSignInCookie);
  stale.forEach((name) => request.cookies.delete(name));
  const finish = (res: NextResponse) => {
    stale.forEach((name) => res.cookies.set(name, "", { ...activeCookieOptions, maxAge: 0 }));
    return withHeaders(res, csp);
  };

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const needsAuthCheck = PROTECTED.some((r) => r.test(path)) || AUTH_PAGES.some((r) => r.test(path));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (needsAuthCheck && url && key) {
    const supabase = createServerClient(url, key, {
      global: { fetch: authFetch },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          // Hand the renewed sign-in to the page too, or it would try the used-up one.
          requestHeaders.set("cookie", request.headers.get("cookie") ?? "");
          response = NextResponse.next({ request: { headers: requestHeaders } });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: process.env.NODE_ENV === "production",
            }),
          );
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    const signedIn = Boolean(data.user);

    if (!signedIn && PROTECTED.some((r) => r.test(path))) {
      const login = request.nextUrl.clone();
      login.pathname = "/login";
      login.search = `?next=${encodeURIComponent(path)}${stale.length ? "&idle=1" : ""}`;
      return finish(NextResponse.redirect(login));
    }
    if (signedIn && AUTH_PAGES.some((r) => r.test(path))) {
      const app = request.nextUrl.clone();
      app.pathname = "/app";
      app.search = "";
      return finish(NextResponse.redirect(app));
    }
    if (signedIn) response.cookies.set(ACTIVE_COOKIE, "1", activeCookieOptions);
  } else if (needsAuthCheck && PROTECTED.some((r) => r.test(path))) {
    // Misconfigured auth: fail closed.
    return finish(NextResponse.redirect(new URL("/login", request.url)));
  }

  return finish(response);
}

function withHeaders(res: NextResponse, csp: string) {
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|robots.txt|sitemap.xml).*)",
  ],
};
