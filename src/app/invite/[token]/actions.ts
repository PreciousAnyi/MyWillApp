"use server";

import { fail, ok, type ActionResult } from "@/lib/utils";
import { getClientIp } from "@/server/auth/session";
import { answerInvite } from "@/server/data/invites";
import { LIMITS, rateLimitAll } from "@/server/ratelimit";

export async function answerInviteAction(token: string, accepted: boolean): Promise<ActionResult> {
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `invite:ip:${ip}`, ...LIMITS.inviteIp }]))) return fail("Too many attempts. Please try again later.");
  if (!(await answerInvite(String(token), accepted === true, ip))) return fail("This link is no longer active.");
  return ok();
}
