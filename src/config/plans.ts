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
  monthlyNgn: number;
  yearlyNgn: number;
  maxTrustees: number;
  /** null = unlimited */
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
    monthlyNgn: 0,
    yearlyNgn: 0,
    maxTrustees: 1,
    maxAssets: 10,
    channels: ["email"],
    documentUploads: false,
    features: ["1 trusted person", "Up to 10 assets", "Email check-ins"],
    comingSoon: [],
  },
  family: {
    id: "family",
    name: "Family",
    monthlyNgn: 1500,
    yearlyNgn: 15000,
    maxTrustees: 3,
    maxAssets: null,
    channels: ["email", "sms", "whatsapp"],
    documentUploads: true,
    features: ["3 trusted people", "Unlimited assets", "SMS and WhatsApp check-ins", "Document uploads"],
    comingSoon: [],
  },
  legacy: {
    id: "legacy",
    name: "Legacy",
    monthlyNgn: 4000,
    yearlyNgn: 40000,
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
