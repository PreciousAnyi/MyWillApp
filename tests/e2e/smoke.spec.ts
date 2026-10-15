import { expect, test } from "@playwright/test";

const DISCLAIMER =
  "MyWillApp helps your loved ones find your assets. It is not a legal will and does not replace one. For a legally binding will, consult a lawyer.";

test("landing: hero, disclaimer under the CTA, honest FAQ", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/MyWillApp/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Make sure your family finds");
  await expect(page.getByRole("note", { name: "Legal disclaimer" }).first()).toContainText(DISCLAIMER);
  const faq = page.locator("#faq summary");
  const firstThree = (await faq.allInnerTexts()).slice(0, 3).join(" | ");
  expect(firstThree).toContain("Is this a legal will?");
  await expect(page.locator("footer")).toContainText(DISCLAIMER);
  await expect(page.getByText("Do you store my PINs or passwords?")).toBeVisible();
});

test("signup requires the not-a-legal-will acknowledgment", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("note", { name: "Legal disclaimer" })).toContainText(DISCLAIMER);
  await page.getByLabel("Your full name").fill("Ada Obi");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Password").fill("mango tree by the river");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByText("Please confirm you understand MyWillApp is not a legal will")).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
});

test("protected routes redirect to login", async ({ page }) => {
  for (const path of ["/app", "/app/assets", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
  }
});

test("check-in and release links are noindex/no-store and fail safely", async ({ page, request }) => {
  const r = await request.get("/release/not-a-real-token-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
  expect(r.headers()["cache-control"]).toContain("no-store");
  expect(r.headers()["x-robots-tag"]).toContain("noindex");
  await page.goto("/release/not-a-real-token-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
  await expect(page.getByRole("heading", { name: "This link is no longer active" })).toBeVisible();
  await page.goto("/checkin/short");
  await expect(page.getByText("This link doesn't look right")).toBeVisible();
});

for (const width of [375, 768, 1280]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`no horizontal scroll at ${width}px (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: scheme });
      for (const path of ["/", "/login", "/signup", "/forgot-password", "/verify-email?email=ada@example.com", "/offline"]) {
        await page.goto(path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
        if (path === "/" || path === "/signup") {
          await page.screenshot({ path: `test-results/screens/${path === "/" ? "landing" : "signup"}-${width}-${scheme}.png`, fullPage: path === "/" && width === 375 });
        }
      }
    });
  }
}

test("PWA manifest and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toBe("MyWillApp");
  expect(m.short_name).toBe("MyWillApp");
  expect(m.display).toBe("standalone");
  expect(m.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBe(true);
  expect(await sw.text()).toContain("NEVER_CACHE");
});
