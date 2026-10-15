import { getEnv } from "@/env";

/**
 * CSRF defence for Route Handlers (Server Actions already check Origin).
 * Accepts the request only if Origin (or Referer) matches our own origin.
 */
export function isSameOrigin(req: Request): boolean {
  const allowed = new Set([new URL(getEnv().APP_URL).origin]);
  const host = req.headers.get("host");
  if (host) {
    const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
    allowed.add(`${proto}://${host}`);
  }
  const origin = req.headers.get("origin");
  if (origin) return allowed.has(origin);
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return allowed.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  return false;
}

export function clientIpFrom(req: Request): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
