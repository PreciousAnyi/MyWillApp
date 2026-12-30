/**
 * Single source of truth for plan limits and prices.
 * Display code may read this, but enforcement happens only on the server
 * (see src/server/billing/limits.ts).
 */
export type PlanId = "free" | "family" | "legacy";
export type Channel = "email" | "sms" | "whatsapp";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  monthlyUsd: number;
  yearlyUsd: number;
  /** What Paystack charges, in naira. */
  monthlyNgn: number;
  yearlyNgn: number;
  maxTrustees: number;
  maxAssets: number | null;
  maxLetters: number | null;
  channels: Channel[];
  documentUploads: boolean;
  features: string[];
  comingSoon: string[];
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    monthlyUsd: 0,
    yearlyUsd: 0,
    monthlyNgn: 0,
    yearlyNgn: 0,
    maxTrustees: 1,
    maxAssets: 1,
    maxLetters: 1,
    channels: ["email"],
    documentUploads: false,
    features: ["1 trusted person", "1 asset", "1 personal letter", "Your final wishes", "Email check-ins"],
    comingSoon: [],
  },
  family: {
    id: "family",
    name: "Family",
    monthlyUsd: 3,
    yearlyUsd: 30,
    monthlyNgn: 1500,
    yearlyNgn: 15000,
    maxTrustees: 3,
    maxAssets: null,
    maxLetters: null,
    channels: ["email", "sms", "whatsapp"],
    documentUploads: true,
    features: ["3 trusted people", "Unlimited assets", "Unlimited letters", "Choose who gets what", "Document uploads"],
    comingSoon: [],
  },
  legacy: {
    id: "legacy",
    name: "Legacy",
    monthlyUsd: 8,
    yearlyUsd: 80,
    monthlyNgn: 4000,
    yearlyNgn: 40000,
    maxTrustees: 5,
    maxAssets: null,
    maxLetters: null,
    channels: ["email", "sms", "whatsapp"],
    documentUploads: true,
    features: ["Everything in Family", "5 trusted people", "Priority support"],
    comingSoon: ["Phone call escalation", "Optional lawyer-reviewed will"],
  },
};

export const PLAN_ORDER: PlanId[] = ["free", "family", "legacy"];

export function getPlan(id: string | null | undefined): PlanDefinition {
  return PLANS[(id as PlanId) in PLANS ? (id as PlanId) : "free"];
}

/** What this installation can really do today. Decided on the server from its settings. */
export interface Capabilities {
  payments: boolean;
  /** Paystack's test mode: the whole flow works, but only with test cards and no money. */
  testPayments?: boolean;
  sms: boolean;
  whatsapp: boolean;
}

/** Feature lines for the pricing cards. Anything not switched on is shown as coming soon, never as included. */
export function planFeatures(id: PlanId, caps: Capabilities): { included: string[]; comingSoon: string[] } {
  const plan = PLANS[id];
  const included = [...plan.features];
  const comingSoon = [...plan.comingSoon];
  if (id === "family") {
    (caps.sms ? included : comingSoon).push("SMS check-ins");
    (caps.whatsapp ? included : comingSoon).push("WhatsApp check-ins");
  }
  return { included, comingSoon };
}
