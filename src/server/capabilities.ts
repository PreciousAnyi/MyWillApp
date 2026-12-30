import type { Capabilities } from "@/config/plans";
import { getEnv, messagingMode, type Env } from "@/env";

export function whatsappReady(env: Env = getEnv()): boolean {
  return Boolean(env.WHATSAPP_ENABLED && env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

export function paymentsReady(env: Env = getEnv()): boolean {
  return Boolean(
    env.PAYSTACK_SECRET_KEY &&
      env.PAYSTACK_PLAN_FAMILY_MONTHLY &&
      env.PAYSTACK_PLAN_FAMILY_YEARLY &&
      env.PAYSTACK_PLAN_LEGACY_MONTHLY &&
      env.PAYSTACK_PLAN_LEGACY_YEARLY,
  );
}

export function getCapabilities(): Capabilities {
  const env = getEnv();
  return {
    payments: paymentsReady(env),
    sms: messagingMode(env) === "console" || Boolean(env.TERMII_API_KEY),
    whatsapp: whatsappReady(env),
  };
}

/** With hosted Supabase, Google is switched on in its dashboard. On our own server it needs a Google client ID. */
export function googleSignInReady(): boolean {
  return !process.env.AUTH_INTERNAL_URL || process.env.GOOGLE_SIGN_IN === "true";
}
