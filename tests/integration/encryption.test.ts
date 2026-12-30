import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decryptBytes, encryptBytes } from "@/server/crypto/encryption";
import { exportUserData } from "@/server/data/account";
import { assetSummary, createAsset, getAsset, listAssets, updateAsset } from "@/server/data/assets";
import { encryptExisting } from "@/server/data/encryptExisting";
import { fileResponseHeaders, getOwnedFile, readFileBytes, storeFile } from "@/server/data/files";
import { assets, files } from "@/server/db/schema";
import { rowsOf } from "@/server/ratelimit";
import { createTestDb, createUser, PDF_BYTES, PNG_BYTES, type TestContext } from "../helpers/db";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(() => ctx.close());

const dump = async (table: string, userId: string) =>
  JSON.stringify(rowsOf(await ctx.db.execute(sql`select * from ${sql.identifier(table)} where user_id = ${userId}`)));

describe("asset details", () => {
  it("are unreadable in the database and unchanged for the owner", async () => {
    const u = await createUser(ctx);
    const id = await createAsset(u.id, "family", {
      category: "land",
      name: "Plot in Nnewi",
      institution: "Zenith Trustees",
      location: "Umudim village",
      estimatedValueNgn: 7654321.5,
    });
    const raw = await dump("assets", u.id);
    for (const plain of ["Nnewi", "Zenith", "Umudim", "7654321", '"land"']) expect(raw).not.toContain(plain);
    expect(await getAsset(u.id, id)).toMatchObject({
      category: "land",
      name: "Plot in Nnewi",
      institution: "Zenith Trustees",
      location: "Umudim village",
      estimatedValueNgn: 7654321.5,
    });
    await updateAsset(u.id, id, { category: "land", name: "Renamed plot" });
    expect(await getAsset(u.id, id)).toMatchObject({ name: "Renamed plot", institution: "", estimatedValueNgn: null });
  });

  it("can still be searched, filtered and added up", async () => {
    const u = await createUser(ctx);
    await createAsset(u.id, "family", { category: "bank_account", name: "Savings", institution: "GTBank", estimatedValueNgn: 1000.25 });
    await createAsset(u.id, "family", { category: "land", name: "100% mine", location: "Ibeju-Lekki", estimatedValueNgn: 500 });
    await createAsset(u.id, "family", { category: "other", name: "Box" });
    const names = async (f: Parameters<typeof listAssets>[1]) => (await listAssets(u.id, f)).map((a) => a.name).sort();
    expect(await names({ q: "gtb" })).toEqual(["Savings"]);
    expect(await names({ q: " LEKKI " })).toEqual(["100% mine"]);
    expect(await names({ q: "%" })).toEqual(["100% mine"]);
    expect(await names({ category: "land" })).toEqual(["100% mine"]);
    expect(await names({ category: "land", q: "savings" })).toEqual([]);
    expect(await names({})).toHaveLength(3);
    expect(await assetSummary(u.id)).toEqual({ count: 3, totalNgn: 1500.25 });
  });
});

describe("documents", () => {
  it("are unreadable in storage, along with their names, and come back exactly", async () => {
    const u = await createUser(ctx);
    const row = await storeFile({ userId: u.id, buffer: PDF_BYTES, originalName: "c-of-o Ikoyi.pdf", purpose: "asset_doc" });
    const stored = ctx.storage.files.get(row.storageKey)!;
    expect(stored.includes(PDF_BYTES.subarray(0, 8))).toBe(false);
    expect(await dump("files", u.id)).not.toContain("Ikoyi");
    expect((await readFileBytes(row)).equals(PDF_BYTES)).toBe(true);
    expect(fileResponseHeaders(row)).toMatchObject({
      "Content-Length": String(PDF_BYTES.length),
      "Content-Disposition": 'attachment; filename="c-of-o Ikoyi.pdf"',
    });
    const exported = await exportUserData(u.id);
    expect(exported.files[0]).toMatchObject({ name: "c-of-o Ikoyi.pdf" });
    expect(JSON.stringify(exported.files)).not.toContain("ncrypted");
  });

  it("can't be changed, swapped or replaced with a readable file", () => {
    const sealed = encryptBytes(PNG_BYTES, "a/one.png");
    expect(decryptBytes(sealed, "a/one.png").equals(PNG_BYTES)).toBe(true);
    expect(() => decryptBytes(sealed, "a/two.png")).toThrow();
    const changed = Buffer.from(sealed);
    changed[changed.length - 1]! ^= 1;
    expect(() => decryptBytes(changed, "a/one.png")).toThrow();
    expect(() => decryptBytes(PNG_BYTES, "a/one.png")).toThrow();
  });
});

describe("data from before encryption", () => {
  it("is converted once, keeps every value, and survives an unreadable file", async () => {
    const u = await createUser(ctx);
    const [good, half, lost] = [0, 1, 2].map(() => `${u.id}/asset_doc/${randomUUID()}.pdf`) as [string, string, string];
    ctx.storage.files.set(good, PDF_BYTES);
    ctx.storage.files.set(half, encryptBytes(PDF_BYTES, half)); // stopped between the file and its row
    const old = await ctx.db
      .insert(files)
      .values([good, half, lost].map((storageKey) => ({ userId: u.id, storageKey, originalName: "survey plan.pdf", mime: "application/pdf", size: PDF_BYTES.length, purpose: "asset_doc" as const })))
      .returning();
    const [asset] = await ctx.db
      .insert(assets)
      .values({ userId: u.id, category: "land", name: "Old plot", institution: null, location: "Enugu", estimatedValueNgn: "1234.50", docFileId: old[0]!.id })
      .returning();

    expect(await encryptExisting(ctx.db)).toEqual({ assets: 1, files: 2, failed: 1 });
    expect(await getAsset(u.id, asset!.id)).toMatchObject({ category: "land", name: "Old plot", institution: "", location: "Enugu", estimatedValueNgn: 1234.5 });
    const raw = await dump("assets", u.id);
    for (const plain of ["Old plot", "Enugu", "1234.5"]) expect(raw).not.toContain(plain);
    for (const f of old.slice(0, 2)) {
      const row = (await getOwnedFile(u.id, f.id))!;
      expect(row.originalName).toBeNull();
      expect(fileResponseHeaders(row)["Content-Disposition"]).toContain("survey plan.pdf");
      expect((await readFileBytes(row)).equals(PDF_BYTES)).toBe(true);
    }

    ctx.storage.files.set(lost, PDF_BYTES);
    expect(await encryptExisting(ctx.db)).toEqual({ assets: 0, files: 1, failed: 0 });
    expect(await encryptExisting(ctx.db)).toEqual({ assets: 0, files: 0, failed: 0 });
    expect(await ctx.db.select().from(files).where(eq(files.userId, u.id))).toHaveLength(3);
  });
});
