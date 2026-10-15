export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface ShortMessage {
  /** E.164, e.g. +2348031234567 */
  to: string;
  text: string;
}

export interface SendResult {
  providerMessageId?: string;
}

export interface EmailProvider {
  readonly name: string;
  sendEmail(msg: EmailMessage): Promise<SendResult>;
}

export interface SmsProvider {
  readonly name: string;
  sendSms(msg: ShortMessage): Promise<SendResult>;
}

export interface WhatsAppProvider {
  readonly name: string;
  sendWhatsApp(msg: ShortMessage): Promise<SendResult>;
}

export interface Messaging {
  email: EmailProvider;
  /** null when no SMS provider is configured */
  sms: SmsProvider | null;
  /** null when WhatsApp is disabled (default) */
  whatsapp: WhatsAppProvider | null;
}
