import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { middleware } from "@/middleware";

const visit = (path: string, cookie: string) => middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { cookie } }));

it("a sign-in nobody has used for a while is forgotten on the next visit", async () => {
  const res = await visit("/app/letters", "sb-x-auth-token=abc; sb-x-auth-token-code-verifier=v");
  expect(res.headers.get("location")).toContain("/login?next=%2Fapp%2Fletters&idle=1");
  const cleared = res.headers.getSetCookie();
  expect(cleared).toHaveLength(1);
  expect(cleared[0]).toMatch(/^sb-x-auth-token=;.*Max-Age=0/);
});

it("also on pages and routes that aren't behind the login", async () => {
  for (const path of ["/", "/reset-password", "/api/export"]) {
    expect((await visit(path, "sb-x-auth-token.0=abc")).headers.getSetCookie()[0], path).toMatch(/Max-Age=0/);
  }
});

it("leaves a recent sign-in alone", async () => {
  expect((await visit("/", "sb-x-auth-token=abc; mw_active=1")).headers.getSetCookie()).toHaveLength(0);
});
