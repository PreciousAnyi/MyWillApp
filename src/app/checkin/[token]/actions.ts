"use server";

import { formatDate } from "@/lib/format";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { audit } from "@/server/audit";
import { getClientIp } from "@/server/auth/session";
import { consumeCheckinToken, recordCheckin, sourceForChannel } from "@/server/data/checkins";
import { LIMITS, rateLimitAll } from "@/server/ratelimit";

export async function confirmCheckinAction(token: string): Promise<ActionResult<{ nextDue: string }>> {
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `checkin-link:ip:${ip}`, ...LIMITS.checkinLink }]))) {
    return fail("Too many attempts. Please wait a while, or log in and tap “I'm okay”.");
  }
  const used = await consumeCheckinToken(String(token));
  if (!used) {
    await audit("anonymous", "checkin:link_invalid", null, {}, ip);
    return fail("This link has already been used or has expired. Please log in and tap “I'm okay” instead.");
  }
  const { nextDueAt } = await recordCheckin(used.userId, sourceForChannel(used.channel));
  return ok({ nextDue: formatDate(nextDueAt) });
}
