import type { EmailMessage, EmailProvider, SendResult, ShortMessage, SmsProvider, WhatsAppProvider } from "./types";

export interface CapturedMessage {
  channel: "email" | "sms" | "whatsapp";
  to: string;
  subject?: string;
  text: string;
  at: Date;
}

export class ConsoleProvider implements EmailProvider, SmsProvider, WhatsAppProvider {
  readonly name = "console";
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
