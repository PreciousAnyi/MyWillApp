export const brand = {
  name: "MyWillApp",
  slug: "mywillapp",
  tagline: "Make sure your loved ones find what you worked for.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? process.env.SUPPORT_EMAIL ?? "support@mywillapp.test",
  colors: {
    primary: "#8B1A2B",
    accent: "#8B1A2B",
    background: "#0D0809",
  },
} as const;

/** Shown wherever users might assume this is legally binding. Do not edit casually. */
export const LEGAL_DISCLAIMER =
  "MyWillApp helps your loved ones find your assets. It is not a legal will and does not replace one. For a legally binding will, consult a lawyer.";

export const DISCLAIMER_ACK = "I understand MyWillApp is not a legal will";

export const NO_SECRETS_WARNING =
  "Never enter PINs, passwords or card numbers here. Record where the asset is, not the keys.";
