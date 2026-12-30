import { describe, expect, it, vi } from "vitest";
import { readiness, type ReadinessInput } from "@/lib/readiness";
import { MetaWhatsAppProvider } from "@/server/messaging/whatsapp";
import { ownerReminder } from "@/server/messaging/templates";
import { assuranceLevel } from "@/server/auth/session";

const now = new Date("2026-12-01T00:00:00Z");
const base: ReadinessInput = {
  assets: [{ id: "a", name: "Opay", reviewedAt: now, sharing: { all: true } }],
  trustees: [{ id: "t", fullName: "Ada Obi", role: "both", inviteStatus: "accepted" }],
  letters: [],
};
const keys = (i: Partial<ReadinessInput>) => readiness({ ...base, ...i }, now).map((x) => x.key);

describe("what needs a look", () => {
  it("is empty when all is well", () => expect(keys({})).toEqual([]));
  it("spots each gap", () => {
    expect(keys({ trustees: [{ ...base.trustees[0]!, role: "verifier" }] })).toEqual(["no-beneficiary"]);
    expect(keys({ trustees: [{ ...base.trustees[0]!, inviteStatus: "declined" }] })).toEqual(["declined-t"]);
    expect(keys({ trustees: [{ ...base.trustees[0]!, inviteStatus: "none" }] })).toEqual(["unasked"]);
    expect(keys({ assets: [{ ...base.assets[0]!, sharing: { all: false, trusteeIds: [] } }] })).toEqual(["orphan-asset"]);
    expect(keys({ assets: [{ ...base.assets[0]!, reviewedAt: new Date("2026-01-01") }] })).toEqual(["stale"]);
    expect(keys({ letters: [{ title: "x", to: null }] })).toEqual(["orphan-letter"]);
  });
});

describe("WhatsApp", () => {
  it("sends the approved template with the name and link", async () => {
    let sent: { url: string; body: Record<string, unknown> } | undefined;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent = { url, body: JSON.parse(String(init.body)) };
      return Response.json({ messages: [{ id: "wamid.1" }] });
    });
    const p = new MetaWhatsAppProvider({ token: "t", phoneNumberId: "123", version: "v23.0", language: "en" });
    const msg = ownerReminder({ name: "Ada", checkinUrl: "https://x.test/checkin/abc", graceEndsAt: now });
    expect(await p.sendWhatsApp({ to: "+2348031234567", text: msg.short, template: msg.whatsapp })).toEqual({ providerMessageId: "wamid.1" });
    expect(sent!.url).toBe("https://graph.facebook.com/v23.0/123/messages");
    expect(sent!.body).toMatchObject({ to: "2348031234567", type: "template", template: { name: "checkin_reminder" } });
    await expect(p.sendWhatsApp({ to: "+1", text: "hi" })).rejects.toThrow(/template/);
    vi.stubGlobal("fetch", async () => Response.json({ error: { message: "Invalid token" } }, { status: 401 }));
    await expect(p.sendWhatsApp({ to: "+1", text: "hi", template: { name: "x", params: [] } })).rejects.toThrow(/Invalid token/);
    vi.unstubAllGlobals();
  });
});

it("reads the sign-in level from a token and treats anything odd as not enough", () => {
  const t = (c: object) => `x.${Buffer.from(JSON.stringify(c)).toString("base64url")}.y`;
  expect(assuranceLevel(t({ aal: "aal2" }))).toBe("aal2");
  expect(assuranceLevel(t({}))).toBeNull();
  expect(assuranceLevel("rubbish")).toBeNull();
  expect(assuranceLevel(undefined)).toBeNull();
});
