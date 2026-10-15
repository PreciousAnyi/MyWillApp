/**
 * User B must not be able to read, update or delete anything belonging to user A
 * through the data-access layer that every route and Server Action uses.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAsset, deleteAsset, getAsset, listAssets, updateAsset } from "@/server/data/assets";
import { listCheckins, recordCheckin } from "@/server/data/checkins";
import { deleteOwnedFile, getOwnedFile, storeFile } from "@/server/data/files";
import { deleteQuestion, listQuestions, setQuestions } from "@/server/data/securityQuestions";
import { createTrustee, deleteTrustee, getTrustee, listTrustees, updateTrustee } from "@/server/data/trustees";
import { exportUserData } from "@/server/data/account";
import { createTestDb, createUser, PDF_BYTES, type TestContext } from "../helpers/db";

let ctx: TestContext;
let A: { id: string };
let B: { id: string };
let assetId: string;
let trusteeId: string;
let fileId: string;

beforeAll(async () => {
  ctx = await createTestDb();
  A = await createUser(ctx, { name: "Adaeze A", plan: "family" });
  B = await createUser(ctx, { name: "Bola B", plan: "family" });
  const file = await storeFile({ userId: A.id, buffer: PDF_BYTES, originalName: "c-of-o.pdf", purpose: "asset_doc" });
  fileId = file.id;
  assetId = await createAsset(A.id, "family", { category: "land", name: "Plot in Ibeju-Lekki", notes: "C of O in the brown envelope" }, fileId);
  trusteeId = await createTrustee(A.id, "family", { fullName: "Chidi A", relationship: "Brother", phone: "08031234567", email: "chidi@example.com", role: "both" });
  await setQuestions(A.id, {
    items: [
      { question: "Primary school?", answer: "St Mary" },
      { question: "First pet?", answer: "Bingo" },
      { question: "Hometown?", answer: "Nsukka" },
    ],
  });
  await recordCheckin(A.id, "app");
});

afterAll(async () => ctx.close());

describe("authorization: user B vs user A's data", () => {
  it("assets: B cannot read, list, update or delete A's asset", async () => {
    expect(await getAsset(B.id, assetId)).toBeNull();
    expect(await listAssets(B.id)).toEqual([]);
    await expect(updateAsset(B.id, assetId, { category: "land", name: "Hijacked" })).rejects.toThrow(/could not be found/);
    expect(await deleteAsset(B.id, assetId)).toBe(false);
    // A's asset is untouched
    const a = await getAsset(A.id, assetId);
    expect(a?.name).toBe("Plot in Ibeju-Lekki");
    expect(a?.notes).toBe("C of O in the brown envelope");
  });

  it("assets: B cannot attach A's file to their own asset", async () => {
    await expect(createAsset(B.id, "family", { category: "other", name: "Mine" }, fileId)).rejects.toThrow(/could not be found/);
  });

  it("trustees: B cannot read, list, update or delete A's trustee", async () => {
    expect(await getTrustee(B.id, trusteeId)).toBeNull();
    expect(await listTrustees(B.id)).toEqual([]);
    await expect(
      updateTrustee(B.id, "family", trusteeId, { fullName: "X Y", relationship: "None", phone: "08030000000", email: "", role: "beneficiary" }),
    ).rejects.toThrow(/could not be found/);
    expect(await deleteTrustee(B.id, trusteeId)).toBe(false);
    expect((await getTrustee(A.id, trusteeId))?.fullName).toBe("Chidi A");
  });

  it("files: B cannot fetch or delete A's file", async () => {
    expect(await getOwnedFile(B.id, fileId)).toBeNull();
    expect(await deleteOwnedFile(B.id, fileId)).toBe(false);
    expect(await getOwnedFile(A.id, fileId)).not.toBeNull();
  });

  it("check-ins: B sees none of A's history", async () => {
    expect(await listCheckins(B.id)).toEqual([]);
    expect((await listCheckins(A.id)).length).toBe(1);
  });

  it("security questions: B can't see or delete A's questions, and no hashes are ever returned", async () => {
    expect((await listQuestions(B.id)).questions).toEqual([]);
    const own = await listQuestions(A.id);
    expect(own.questions).toHaveLength(3);
    expect(JSON.stringify(own)).not.toMatch(/argon2|answer/i);
    const first = own.questions[0]!;
    await deleteQuestion(B.id, first.id);
    expect((await listQuestions(A.id)).questions).toHaveLength(3);
  });

  it("export: B's export contains nothing of A's", async () => {
    const data = await exportUserData(B.id);
    expect(data.assets).toEqual([]);
    expect(data.trustees).toEqual([]);
    expect(data.files).toEqual([]);
    expect(JSON.stringify(data)).not.toContain("Ibeju");
  });

  it("rejects malformed ids without touching the database", async () => {
    expect(await getAsset(A.id, "../../etc/passwd")).toBeNull();
    expect(await getOwnedFile(A.id, "1 or 1=1")).toBeNull();
  });
});
