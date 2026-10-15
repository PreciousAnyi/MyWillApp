import { describe, expect, it } from "vitest";
import { normalizeAnswer } from "@/lib/answers";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { findSensitive, luhnValid } from "@/lib/sensitive-guard";
import { assetSchema, passwordSchema, signupSchema } from "@/lib/validation";
import { checkUpload, sniffMime } from "@/server/storage/validate";
import { decrypt, encrypt } from "@/server/crypto/encryption";
import { hashAnswer, verifyAnswer, verifyAnswerSet } from "@/server/crypto/answers";
import { PDF_BYTES, PNG_BYTES } from "../helpers/db";

describe("card number / BVN / NIN guard", () => {
  it("validates Luhn", () => {
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
  });

  it.each([
    "4111 1111 1111 1111",
    "my card is 5399-8300-0000-0008 thanks",
    "5061020000000000094",
    "4222222222222",
  ])("rejects card number: %s", (text) => {
    expect(findSensitive(text)).toBe("card_number");
  });

  it.each([
    "BVN 22123456789",
    "my nin is 12345678901",
    "Bank Verification Number: 221 2345 6789",
  ])("rejects BVN/NIN: %s", (text) => {
    expect(findSensitive(text)).toBe("bvn_nin");
  });

  it.each([
    "Account ending 4821 at GTBank Ikeja",
    "phone number 0803 123 4567",
    "+234 803 123 4567",
    "4111 1111 1111 1112",
    "Plot 12, Lekki Phase 1, 0803 123 4567",
    "Opay wallet linked to 08031234567",
    "Account number 0123456789 at Access Bank",
  ])("allows ordinary text: %s", (text) => {
    expect(findSensitive(text)).toBeNull();
  });

  it("is enforced by the shared asset schema (server side)", () => {
    const r = assetSchema.safeParse({ category: "bank_account", name: "GTBank", notes: "card 4111111111111111" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["notes"]);
  });
});

describe("phone numbers", () => {
  it.each([
    ["+234 803 123 4567", "+2348031234567"],
    ["+234 0803 123 4567", "+2348031234567"],
    ["+44 7700 900123", "+447700900123"],
    ["+44 (0)7700 900123", "+447700900123"],
    ["0044 7700 900123", "+447700900123"],
    ["+1 (415) 555-0100", "+14155550100"],
    ["+254 712 345678", "+254712345678"],
  ])("normalizes %s", (input, out) => expect(normalizePhone(input)).toBe(out));

  it.each(["08031234567", "07700 900123", "+0803123456", "+12345", "+1234567890123456", "hello"])("rejects %s", (input) =>
    expect(normalizePhone(input)).toBeNull(),
  );

  it.each([
    ["+2348031234567", "+234 803 123 4567"],
    ["+447700900123", "+44 7700 900123"],
    ["+14155550100", "+1 415 555 0100"],
    ["+254712345678", "+254712345678"],
  ])("formats %s", (input, out) => expect(formatPhone(input)).toBe(out));
});

describe("passwords and signup", () => {
  it("requires 10+ characters and rejects common passwords", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("password123").success).toBe(false);
    expect(passwordSchema.safeParse("Nigeria1234").success).toBe(false);
    expect(passwordSchema.safeParse("mango tree by the river").success).toBe(true);
  });

  it("requires the not-a-legal-will acknowledgment", () => {
    const base = { fullName: "Ada Obi", email: "ada@example.com", password: "mango tree by the river" };
    expect(signupSchema.safeParse(base).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, acknowledge: false }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, acknowledge: true }).success).toBe(true);
  });
});

describe("encryption at rest", () => {
  it("round-trips with a random IV per value", () => {
    const a = encrypt("Under the mattress, left side")!;
    const b = encrypt("Under the mattress, left side")!;
    expect(a).not.toEqual(b);
    expect(a.startsWith("v1:")).toBe(true);
    expect(a).not.toContain("mattress");
    expect(decrypt(a)).toBe("Under the mattress, left side");
  });

  it("detects tampering", () => {
    const c = encrypt("secret place")!;
    const parts = c.split(":");
    const ct = Buffer.from(parts[3]!, "base64");
    ct[0] = ct[0]! ^ 1;
    parts[3] = ct.toString("base64");
    expect(() => decrypt(parts.join(":"))).toThrow();
  });
});

describe("security answers", () => {
  it("normalizes case, punctuation and spacing", () => {
    expect(normalizeAnswer("  Mrs. Adebayo-Okon!  ")).toBe("mrs adebayookon");
    expect(normalizeAnswer("ÒGBÓMỌ̀ṢỌ́")).toBe("ogbomoso");
  });

  it("hashes with Argon2id and verifies normalized answers", async () => {
    const h = await hashAnswer("St. Mary's Primary");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(h).not.toContain("mary");
    expect(await verifyAnswer(h, "st marys   primary")).toBe(true);
    expect(await verifyAnswer(h, "St Peter's")).toBe(false);
  });

  it("requires at least 75% correct and never says which failed", async () => {
    const hashes = await Promise.all(["a", "b", "c", "d"].map(hashAnswer));
    expect(await verifyAnswerSet(hashes, ["a", "b", "c", "x"])).toEqual({ passed: true, total: 4 });
    expect(await verifyAnswerSet(hashes, ["a", "b", "x", "x"])).toEqual({ passed: false, total: 4 });
    const three = hashes.slice(0, 3);
    expect((await verifyAnswerSet(three, ["a", "b", "x"])).passed).toBe(false);
  });
});

describe("uploads", () => {
  it("detects type from magic bytes, not names", () => {
    expect(sniffMime(PNG_BYTES)).toBe("image/png");
    expect(sniffMime(PDF_BYTES)).toBe("application/pdf");
    expect(sniffMime(Buffer.from("<script>alert(1)</script>"))).toBeNull();
    expect(checkUpload(Buffer.from("MZ executable"), "photo.png")).toEqual({ ok: false, error: "Only PDF, JPG and PNG files are allowed." });
  });

  it("rejects files over 5MB", () => {
    const big = Buffer.concat([PDF_BYTES, Buffer.alloc(5 * 1024 * 1024)]);
    expect(checkUpload(big, "x.pdf").ok).toBe(false);
  });
});
