"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { useActionTransition } from "@/lib/use-action-transition";
import { cancelPlanAction } from "../actions";

export function SubscriptionCard({ planName, billing, status, periodEnd }: { planName: string; billing: string; status: "active" | "non_renewing" | "past_due" | "ended"; periodEnd: Date }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const renews = status === "active" || status === "past_due";
  return (
    <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-lg font-semibold">
          {planName}, billed {billing}
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          {status === "active" && `Renews on ${formatDate(periodEnd)}.`}
          {status === "past_due" && "Your last payment didn't go through. Paystack will try again soon."}
          {!renews && `Cancelled. You keep ${planName} until ${formatDate(periodEnd)}, and nothing you've saved will be deleted.`}
        </p>
      </div>
      {renews && (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Cancel plan
        </Button>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cancel your plan?"
        description={`You keep ${planName} until ${formatDate(periodEnd)} and won't be charged again. After that you move to Free. Your people, assets and letters are all kept, and we still check in with you by email.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Keep my plan
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await cancelPlanAction();
                  if (res.ok) {
                    toast.success(res.message ?? "Cancelled.");
                    setOpen(false);
                    router.refresh();
                  } else toast.error(res.error);
                })
              }
            >
              Cancel plan
            </Button>
          </>
        }
      />
    </Card>
  );
}
