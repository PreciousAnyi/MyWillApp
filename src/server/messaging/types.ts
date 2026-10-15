export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface ShortMessage {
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
  sms: SmsProvider | null;
  whatsapp: WhatsAppProvider | null;
}
