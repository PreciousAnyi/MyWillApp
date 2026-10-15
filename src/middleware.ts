import { createServerClient } from "@supabase/ssr";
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
    "manifest-src 'self'",
    "worker-src 'self'",
    ...((process.env.APP_URL ?? "").startsWith("https:") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export async function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const path = request.nextUrl.pathname;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const needsAuthCheck = PROTECTED.some((r) => r.test(path)) || AUTH_PAGES.some((r) => r.test(path));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (needsAuthCheck && url && key) {
    // Refreshes the Supabase session cookie and tells us who is signed in.
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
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
      login.search = `?next=${encodeURIComponent(path)}`;
      return withHeaders(NextResponse.redirect(login), csp);
    }
    if (signedIn && AUTH_PAGES.some((r) => r.test(path))) {
      const app = request.nextUrl.clone();
      app.pathname = "/app";
      app.search = "";
      return withHeaders(NextResponse.redirect(app), csp);
    }
  } else if (needsAuthCheck && PROTECTED.some((r) => r.test(path))) {
    // Misconfigured auth: fail closed.
    return withHeaders(NextResponse.redirect(new URL("/login", request.url)), csp);
  }

  return withHeaders(response, csp);
}

function withHeaders(res: NextResponse, csp: string) {
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: [
    // Everything except static assets, images and PWA files.
    "/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest|robots.txt|sitemap.xml).*)",
  ],
};
