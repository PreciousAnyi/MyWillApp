import type { EmailMessage, EmailProvider, SendResult, ShortMessage, SmsProvider, WhatsAppProvider } from "./types";

export interface CapturedMessage {
  channel: "email" | "sms" | "whatsapp";
  to: string;
  subject?: string;
  text: string;
  at: Date;
}

/**
 * Development transport: prints messages to the terminal instead of sending them,
 * so the whole product works locally with no paid service.
 * It deliberately prints links (that's how you click them in dev), so it must never
 * be the transport in production. getMessaging() enforces that.
 */
export class ConsoleProvider implements EmailProvider, SmsProvider, WhatsAppProvider {
  readonly name = "console";
  /** Last messages, for tests. */
  readonly outbox: CapturedMessage[] = [];
  constructor(private readonly quiet = false) {}

  private print(m: CapturedMessage) {
    this.outbox.push(m);
    if (this.outbox.length > 500) this.outbox.shift();
    if (this.quiet) return;
    const line = "─".repeat(60);
    console.log(
      `\n${line}\n[dev ${m.channel}] to ${m.to}${m.subject ? `\nSubject: ${m.subject}` : ""}\n\n${m.text}\n${line}\n`,
    );
  }

  async sendEmail(msg: EmailMessage): Promise<SendResult> {
    this.print({ channel: "email", to: msg.to, subject: msg.subject, text: msg.text, at: new Date() });
    return { providerMessageId: `console-${Date.now()}` };
  }

  async sendSms(msg: ShortMessage): Promise<SendResult> {
    this.print({ channel: "sms", to: msg.to, text: msg.text, at: new Date() });
    return { providerMessageId: `console-${Date.now()}` };
  }

  async sendWhatsApp(msg: ShortMessage): Promise<SendResult> {
    this.print({ channel: "whatsapp", to: msg.to, text: msg.text, at: new Date() });
    return { providerMessageId: `console-${Date.now()}` };
  }
}
