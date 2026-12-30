import { getEnv, messagingMode } from "@/env";
import { logger } from "../logger";
import { ConsoleProvider } from "./console";
import { NodemailerEmailProvider } from "./nodemailer";
import { TermiiSmsProvider } from "./termii";
import type { Messaging } from "./types";
import { MetaWhatsAppProvider } from "./whatsapp";
import { whatsappReady } from "../capabilities";

let cached: Messaging | undefined;

export function getMessaging(): Messaging {
  if (cached) return cached;
  const env = getEnv();
  const mode = messagingMode(env);

  if (mode === "console") {
    if (env.NODE_ENV === "production" && env.MESSAGING_MODE !== "console") {
      throw new Error("Console messaging is not allowed in production");
    }
    const c = new ConsoleProvider(env.NODE_ENV === "test");
    cached = { email: c, sms: c, whatsapp: c };
    return cached;
  }

  if (!env.SMTP_HOST) {
    throw new Error("MESSAGING_MODE=live needs SMTP_HOST, SMTP_USER and SMTP_PASSWORD");
  }
  const email = new NodemailerEmailProvider({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    password: env.SMTP_PASSWORD,
    from: env.EMAIL_FROM,
  });
  const sms = env.TERMII_API_KEY ? new TermiiSmsProvider(env.TERMII_API_KEY, env.TERMII_SENDER_ID) : null;
  const whatsapp = whatsappReady(env)
    ? new MetaWhatsAppProvider({
        token: env.WHATSAPP_TOKEN!,
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID!,
        version: env.WHATSAPP_API_VERSION,
        language: env.WHATSAPP_TEMPLATE_LANG,
      })
    : null;
  logger.info({ email: email.name, sms: sms?.name ?? "off", whatsapp: whatsapp?.name ?? "off" }, "messaging ready");
  cached = { email, sms, whatsapp };
  return cached;
}

export function setMessagingForTesting(m: Messaging | undefined) {
  cached = m;
}

export async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<{ value?: T; error?: unknown; attempts: number }> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return { value: await fn(), attempts: i };
    } catch (err) {
      lastErr = err;
      if (i < attempts) await new Promise((r) => setTimeout(r, process.env.NODE_ENV === "test" ? 1 : 500 * i));
    }
  }
  return { error: lastErr, attempts };
}
