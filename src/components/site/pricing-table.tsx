"use client";

import { useState } from "react";
import { Check, Clock } from "@/components/ui/icons";
import { PLAN_ORDER, planFeatures, PLANS, type Capabilities, type PlanId } from "@/config/plans";
import { formatNaira, formatUsd } from "@/lib/format";
import { useActionTransition } from "@/lib/use-action-transition";
import { cn } from "@/lib/utils";
import { ButtonLink, Button } from "../ui/button";
import { Badge } from "../ui/card";
import { Tabs } from "../ui/tabs";
import { useToast } from "../ui/toast";
import type { ActionResult } from "@/lib/utils";

type Interval = "monthly" | "yearly";

interface Props {
  mode: "marketing" | "app";
  currentPlan?: PlanId;
  onUpgrade?: (plan: "family" | "legacy", interval: Interval) => Promise<ActionResult<{ url?: string }>>;
  caps: Capabilities;
}

export function PricingTable({ mode, currentPlan, onUpgrade, caps }: Props) {
  const [interval, setInterval] = useState<Interval>("monthly");
  const [pending, startTransition] = useActionTransition();
  const [joined, setJoined] = useState<PlanId | null>(null);
  const toast = useToast();

  return (
    <div>
      <div className="mb-8 flex justify-center">
        <Tabs
          label="Billing period"
          value={interval}
          onChange={setInterval}
          options={[
            { value: "monthly", label: "Monthly" },
            { value: "yearly", label: "Yearly", hint: "2 months free" },
          ]}
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id];
          const features = planFeatures(id, caps);
          // Once people can pay, show exactly what Paystack will charge.
          const price = caps.payments ? (interval === "monthly" ? plan.monthlyNgn : plan.yearlyNgn) : interval === "monthly" ? plan.monthlyUsd : plan.yearlyUsd;
          const featured = id === "family";
          const isCurrent = currentPlan === id;
          return (
            <div
              key={id}
              className={cn(
                "flex flex-col rounded-2xl border bg-surface p-6 shadow-card",
                featured ? "border-primary ring-1 ring-primary" : "border-border",
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-semibold">{plan.name}</h3>
                {featured && <Badge tone="primary">Most popular</Badge>}
                {isCurrent && <Badge tone="success">Your plan</Badge>}
              </div>
              <p className="mt-4">
                <span className="font-display text-4xl font-semibold">{price === 0 ? "Free" : caps.payments ? formatNaira(price, { whole: true }) : formatUsd(price)}</span>
                {price > 0 && <span className="ml-1 text-muted">/{interval === "monthly" ? "month" : "year"}</span>}
              </p>
              <ul className="mt-6 flex-1 space-y-3 text-[15px]">
                {features.included.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                    {f}
                  </li>
                ))}
                {features.comingSoon.map((f) => (
                  <li key={f} className="flex gap-2.5 text-muted">
                    <Clock className="mt-0.5 size-5 shrink-0" aria-hidden />
                    {f} <span className="text-xs">(coming soon)</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                {mode === "marketing" ? (
                  <ButtonLink prefetch={false} href="/signup" variant={featured ? "primary" : "secondary"} className="w-full">
                    {id === "free" ? "Get started free" : `Start with ${plan.name}`}
                  </ButtonLink>
                ) : id === "free" || isCurrent ? (
                  <Button variant="secondary" className="w-full" disabled>
                    {isCurrent ? "Current plan" : "Included"}
                  </Button>
                ) : joined === id ? (
                  <p className="rounded-xl bg-primary-soft p-3 text-center text-sm font-semibold text-primary-ink">
                    You&apos;re on the list. Payments coming soon.
                  </p>
                ) : (
                  <Button
                    className="w-full"
                    variant={featured ? "primary" : "secondary"}
                    loading={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await onUpgrade?.(id as "family" | "legacy", interval);
                        if (res?.ok && res.data?.url) window.location.assign(res.data.url);
                        else if (res?.ok) {
                          setJoined(id);
                          toast.success(res.message ?? "You're on the list.");
                        } else if (res) toast.error(res.error);
                      })
                    }
                  >
                    {currentPlan === "legacy" ? `Switch to ${plan.name}` : `Upgrade to ${plan.name}`}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {mode === "app" && caps.payments && caps.testPayments && (
        <p className="mx-auto mt-6 max-w-xl rounded-xl bg-primary-soft p-3 text-center text-sm text-primary-ink">
          Payments are in test mode, so no money is taken. On Paystack&apos;s page use the test card 4084 0840 8408 4081, any future date and CVV 408.
        </p>
      )}
      {mode === "app" && (
        <p className="mt-4 text-center text-sm text-muted">
          {caps.payments
            ? "Payments are handled by Paystack. We never see your card. Cancel any time and keep your plan until the end of the time you've paid for."
            : "Payments coming soon. Upgrading adds you to the waitlist; you won't be charged."}
        </p>
      )}
    </div>
  );
}
