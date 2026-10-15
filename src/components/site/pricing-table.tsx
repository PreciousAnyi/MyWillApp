"use client";

import { Check, Clock } from "lucide-react";
import { useState, useTransition } from "react";
import { PLAN_ORDER, PLANS, type PlanId } from "@/config/plans";
import { formatNaira } from "@/lib/format";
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
  onUpgrade?: (plan: "family" | "legacy", interval: Interval) => Promise<ActionResult>;
}

export function PricingTable({ mode, currentPlan, onUpgrade }: Props) {
  const [interval, setInterval] = useState<Interval>("monthly");
  const [pending, startTransition] = useTransition();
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
          const price = interval === "monthly" ? plan.monthlyNgn : plan.yearlyNgn;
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
                {featured && <Badge tone="primary">Most families</Badge>}
                {isCurrent && <Badge tone="success">Your plan</Badge>}
              </div>
              <p className="mt-4">
                <span className="font-display text-4xl font-semibold">{price === 0 ? "Free" : formatNaira(price, { whole: true })}</span>
                {price > 0 && <span className="ml-1 text-muted">/{interval === "monthly" ? "month" : "year"}</span>}
              </p>
              <ul className="mt-6 flex-1 space-y-3 text-[15px]">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                    {f}
                  </li>
                ))}
                {plan.comingSoon.map((f) => (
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
                  <p className="rounded-xl bg-primary-soft p-3 text-center text-sm font-semibold text-primary">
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
                        if (res?.ok) {
                          setJoined(id);
                          toast.success("Payments are coming soon. We'll let you know the moment you can upgrade.");
                        } else if (res) toast.error(res.error);
                      })
                    }
                  >
                    Upgrade to {plan.name}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {mode === "app" && <p className="mt-4 text-center text-sm text-muted">Payments coming soon. Upgrading adds you to the waitlist; you won&apos;t be charged.</p>}
    </div>
  );
}
