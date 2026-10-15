"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { releaseAnswersSchema } from "@/lib/validation";
import { getClientIp } from "@/server/auth/session";
import { submitAnswers, submitEvidence } from "@/server/data/releases";
import { UserFacingError } from "@/server/errors";
import { logger } from "@/server/logger";
import { LIMITS, rateLimitAll } from "@/server/ratelimit";

const TOO_MANY = "Too many attempts from this connection. Please try again later.";

export async function submitReleaseAnswersAction(input: unknown): Promise<ActionResult<{ attemptsLeft?: number }>> {
  const parsed = releaseAnswersSchema.safeParse(input);
  if (!parsed.success) return fail("Please answer every question.");
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `release:ip:${ip}`, ...LIMITS.releaseIp }]))) return fail(TOO_MANY);
  const res = await submitAnswers(parsed.data.token, parsed.data.answers, parsed.data.passphrase, ip);
  revalidatePath(`/release/${parsed.data.token}`);
  if (res.ok) return ok();
  return { ok: false, error: res.message, fieldErrors: res.reason === "wrong" ? { attemptsLeft: String(res.attemptsLeft) } : undefined };
}

export async function submitReleaseEvidenceAction(form: FormData): Promise<ActionResult<{ readyForReview: boolean }>> {
  const token = String(form.get("token") ?? "");
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `release:ip:${ip}`, ...LIMITS.releaseIp }]))) return fail(TOO_MANY);
  const uploads: Array<{ buffer: Buffer; name: string }> = [];
  for (const key of ["photo", "document", "extra"]) {
    const f = form.get(key);
    if (f && typeof f !== "string" && f.size > 0) {
      if (f.size > 5 * 1024 * 1024) return fail("Each file must be 5MB or smaller.");
      uploads.push({ buffer: Buffer.from(await f.arrayBuffer()), name: f.name });
    }
  }
  try {
    const r = await submitEvidence(token, uploads, ip);
    revalidatePath(`/release/${token}`);
    return ok(r);
  } catch (err) {
    if (err instanceof UserFacingError) return fail(err.message);
    logger.error({ err }, "evidence upload failed");
    return fail("We couldn't upload your files. Please try again.");
  }
}
