// Dev tool: mobile Core Web Vitals under Lighthouse-like throttling, plus CSP violations.
// Usage: node scripts/perf-check.mjs [baseUrl]   (server must be running)
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const pages = ["/", "/signup", "/login"];
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });

for (const path of pages) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  // Lighthouse "Slow 4G" + 4x CPU slowdown
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`));
    window.__lcp = 0;
    window.__cls = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: "layout-shift", buffered: true });
    window.__tbt = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__tbt += Math.max(0, e.duration - 50)))).observe({ type: "longtask", buffered: true });
  });
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => ({
    fcp: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0),
    lcp: Math.round(window.__lcp),
    cls: Number(window.__cls.toFixed(3)),
    tbt: Math.round(window.__tbt),
    jsKB: Math.round(performance.getEntriesByType("resource").filter((r) => r.initiatorType === "script").reduce((s, r) => s + r.encodedBodySize, 0) / 1024),
    csp: window.__csp,
  }));
  console.log(path.padEnd(8), JSON.stringify(m));
  await ctx.close();
}
await browser.close();
