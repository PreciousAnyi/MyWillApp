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
  maxTrustees: number;
  maxAssets: number | null;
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
    maxTrustees: 1,
    maxAssets: 1,
    channels: ["email"],
    documentUploads: false,
    features: ["1 trusted person", "1 asset", "Email check-ins"],
    comingSoon: [],
  },
  family: {
    id: "family",
    name: "Family",
    monthlyUsd: 3,
    yearlyUsd: 30,
    maxTrustees: 3,
    maxAssets: null,
    channels: ["email", "sms", "whatsapp"],
    documentUploads: true,
    features: ["3 trusted people", "Unlimited assets", "Choose who gets each asset", "SMS and WhatsApp check-ins", "Document uploads"],
    comingSoon: [],
  },
  legacy: {
    id: "legacy",
    name: "Legacy",
    monthlyUsd: 8,
    yearlyUsd: 80,
    maxTrustees: 5,
    maxAssets: null,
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
