import { and, eq, lt, or, sql } from "drizzle-orm";
import type { Channel } from "@/config/plans";
import { getDb } from "../db";
import { reminderLog, type Profile, type Trustee } from "../db/schema";
import { logger } from "../logger";
import { getMessaging, withRetry } from "../messaging";
import type { Rendered } from "../messaging/templates";

export interface DeliveryOutcome {
  channel: Channel;
  recipient: string;
  status: "sent" | "failed" | "skipped";
}

interface LogContext {
  userId: string;
  stage: string;
  cycleDueAt: Date;
}

async function deliver(
  channel: Channel,
  to: string | null,
  msg: Rendered,
): Promise<{ status: "sent" | "failed" | "skipped"; id?: string; error?: string; attempts: number }> {
  const m = getMessaging();
  if (!to) return { status: "skipped", error: "no address", attempts: 0 };
  let send: (() => Promise<{ providerMessageId?: string }>) | null = null;
  if (channel === "email") send = () => m.email.sendEmail({ to, subject: msg.subject, text: msg.text, html: msg.html });
  else if (channel === "sms" && m.sms) send = () => m.sms!.sendSms({ to, text: msg.short });
  else if (channel === "whatsapp" && m.whatsapp) send = () => m.whatsapp!.sendWhatsApp({ to, text: msg.short, template: msg.whatsapp });
  if (!send) return { status: "skipped", error: `${channel} not configured`, attempts: 0 };

  const r = await withRetry(send, 3);
  if (r.error) {
    const error = r.error instanceof Error ? r.error.message.slice(0, 300) : "send failed";
    return { status: "failed", error, attempts: r.attempts };
  }
  return { status: "sent", id: r.value?.providerMessageId, attempts: r.attempts };
}

/**
 * Records the send. The unique index (user, cycle, stage, channel, recipient) makes
 * a duplicate run a no-op; we claim the row BEFORE sending so two concurrent ticks
 * can't both send. A row whose send failed (say the email provider was down) can be
 * claimed again on a later tick, as can one left half-done by a crash.
 */
export const MAX_SEND_ATTEMPTS = 72;

export function retryable() {
  return or(
    and(eq(reminderLog.status, "failed"), lt(reminderLog.attempts, MAX_SEND_ATTEMPTS)),
    and(eq(reminderLog.status, "sending"), lt(reminderLog.sentAt, sql`now() - interval '30 minutes'`)),
  )!;
}

export async function claim(ctx: LogContext, channel: string, recipient: string): Promise<string | null> {
  const rows = await getDb()
    .insert(reminderLog)
    .values({ ...ctx, channel, recipient, status: "sending", attempts: 0 })
    .onConflictDoUpdate({
      target: [reminderLog.userId, reminderLog.cycleDueAt, reminderLog.stage, reminderLog.channel, reminderLog.recipient],
      set: { status: "sending", sentAt: new Date() },
      setWhere: retryable(),
    })
    .returning({ id: reminderLog.id });
  return rows[0]?.id ?? null;
}

export async function finish(id: string, r: { status: string; id?: string; error?: string; attempts: number }) {
  await getDb()
    .update(reminderLog)
    .set({ status: r.status, providerMessageId: r.id ?? null, error: r.error ?? null, attempts: sql`${reminderLog.attempts} + ${r.attempts}`, sentAt: new Date() })
    .where(eq(reminderLog.id, id));
}

/** `render` runs only after the send is claimed, so tokens aren't minted for duplicates. */
export async function sendToOwner(
  profile: Profile,
  channels: Channel[],
  render: (channel: Channel) => Promise<Rendered>,
  ctx: LogContext,
): Promise<DeliveryOutcome[]> {
  const out: DeliveryOutcome[] = [];
  for (const channel of channels) {
    const logId = await claim(ctx, channel, "owner");
    if (!logId) continue;
    const to = channel === "email" ? profile.email : profile.phone;
    const r = to
      ? await deliver(channel, to, await render(channel))
      : { status: "skipped" as const, error: "no address", attempts: 0 };
    await finish(logId, r);
    if (r.status === "failed") logger.warn({ stage: ctx.stage, channel, error: r.error }, "owner delivery failed");
    out.push({ channel, recipient: "owner", status: r.status });
  }
  return out;
}

export async function sendToTrustee(
  trustee: Trustee,
  smsAllowed: boolean,
  msg: Rendered,
  ctx: LogContext | null,
): Promise<DeliveryOutcome[]> {
  const out: DeliveryOutcome[] = [];
  const channels: Channel[] = [];
  if (trustee.email) channels.push("email");
  if (smsAllowed || !trustee.email) channels.push("sms");
  const recipient = `trustee:${trustee.id}`;
  for (const channel of channels) {
    const logId = ctx ? await claim(ctx, channel, recipient) : null;
    if (ctx && !logId) continue;
    const r = await deliver(channel, channel === "email" ? trustee.email : trustee.phoneE164, msg);
    if (logId) await finish(logId, r);
    out.push({ channel, recipient, status: r.status });
  }
  return out;
}
