import type { NextConfig } from "next";

// Static security headers. The Content-Security-Policy is per-request (nonce based)
// and is set in src/middleware.ts.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const noStore = [
  { key: "Cache-Control", value: "no-store, max-age=0" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  // The Docker image runs the small standalone build. Vercel packages the app itself.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  htmlLimitedBots: /.*/,
  serverExternalPackages: ["argon2", "pino"],
  experimental: {
    serverActions: {
      // Evidence/document uploads go through Server Actions; keep a little headroom over 5MB.
      bodySizeLimit: "6mb",
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/release/:path*", headers: noStore },
      { source: "/checkin/:path*", headers: noStore },
      { source: "/invite/:path*", headers: noStore },
      { source: "/app/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
      { source: "/admin/:path*", headers: noStore },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
