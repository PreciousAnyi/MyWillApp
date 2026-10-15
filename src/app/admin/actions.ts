"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { getClientIp, requireAdmin } from "@/server/auth/session";
import { decideReleaseRequest } from "@/server/data/releases";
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
