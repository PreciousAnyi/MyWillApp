import type { SendResult, ShortMessage, SmsProvider } from "./types";

/**
 * Termii SMS (https://developers.termii.com/messaging-api).
 * Enabled only when TERMII_API_KEY is set. Uses the "dnd" route so messages reach
 * numbers on Do-Not-Disturb, which matters for safety reminders. Your sender ID
 * must be approved by Termii first.
 */
export class TermiiSmsProvider implements SmsProvider {
  readonly name = "termii";
  constructor(
    private readonly apiKey: string,
    private readonly senderId: string,
    private readonly baseUrl = "https://api.ng.termii.com",
  ) {}

  async sendSms(msg: ShortMessage): Promise<SendResult> {
    const res = await fetch(`${this.baseUrl}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: this.apiKey,
        to: msg.to.replace(/^\+/, ""),
        from: this.senderId,
        sms: msg.text,
        type: "plain",
        channel: "dnd",
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Termii responded ${res.status}`);
    const json = (await res.json()) as { message_id?: string; code?: string };
    if (json.code && json.code !== "ok") throw new Error(`Termii error code ${json.code}`);
    return { providerMessageId: json.message_id };
  }
}
