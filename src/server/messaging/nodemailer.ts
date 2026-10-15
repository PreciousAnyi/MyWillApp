import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, EmailProvider, SendResult } from "./types";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

/** SMTP email. Works with Resend, Brevo, Zoho, Mailgun and friends via their SMTP credentials. */
export class NodemailerEmailProvider implements EmailProvider {
  readonly name = "smtp";
  private transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user ? { user: config.user, pass: config.password } : undefined,
    });
  }

  async sendEmail(msg: EmailMessage): Promise<SendResult> {
    const info = await this.transporter.sendMail({
      from: this.config.from,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
    return { providerMessageId: info.messageId };
  }
}
