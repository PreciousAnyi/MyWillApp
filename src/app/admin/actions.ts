"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { getClientIp, requireAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { decideReleaseRequest } from "@/server/data/releases";
import { resendReleaseLinks } from "@/server/engine/release";
import { rateLimit } from "@/server/ratelimit";
import { UserFacingError } from "@/server/errors";

const schema = z.object({
  id: z.uuid(),
  approve: z.boolean(),
  note: z.string().trim().min(5, "Please add a short note explaining the decision").max(1000),
});

export async function decideAction(input: unknown): Promise<ActionResult> {
  const { profile } = await requireAdmin();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  try {
    await decideReleaseRequest(profile.userId, parsed.data.id, parsed.data.approve, parsed.data.note, await getClientIp());
  } catch (err) {
    if (err instanceof UserFacingError) return fail(err.message);
    throw err;
  }
  revalidatePath("/admin");
  return ok(undefined, parsed.data.approve ? "Approved. Trusted people have been notified." : "Rejected. Trusted people have been notified.");
}

export async function resendLinksAction(id: string): Promise<ActionResult> {
  const { profile } = await requireAdmin();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Invalid input");
  if (!(await rateLimit(`resend-links:${parsed.data}`, 3, 24 * 60 * 60)).allowed) return fail("Links were already resent a few times today.");
  const reached = await resendReleaseLinks(parsed.data);
  await audit(`admin:${profile.userId}`, "release:links_resent", `request:${parsed.data}`, { reached }, await getClientIp());
  if (reached === 0) return fail("Nobody could be reached. Check that the request is still open and messages are working.");
  return ok(undefined, `Fresh links sent to ${reached === 1 ? "1 person" : `${reached} people`}. Their older links no longer work.`);
}
