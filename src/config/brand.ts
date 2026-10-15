export const brand = {
  name: "MyWillApp",
  slug: "mywillapp",
  tagline: "Make sure your family finds what you worked for.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? process.env.SUPPORT_EMAIL ?? "support@mywillapp.com",
  colors: {
    primary: "#1F4D3A",
    accent: "#C8962E",
    background: "#FAF6EF",
  },
} as const;

/** Shown wherever users might assume this is legally binding. Do not edit casually. */
export const LEGAL_DISCLAIMER =
  "MyWillApp helps your loved ones find your assets. It is not a legal will and does not replace one. For a legally binding will, consult a lawyer.";

export const DISCLAIMER_ACK = "I understand MyWillApp is not a legal will";

/** Shown on every asset form. */
export const NO_SECRETS_WARNING =
  "Never enter PINs, passwords or card numbers here. Record where the asset is, not the keys.";
