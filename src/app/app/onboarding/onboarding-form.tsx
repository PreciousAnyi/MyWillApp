"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { DISCLAIMER_ACK } from "@/config/brand";
import { useActionTransition } from "@/lib/use-action-transition";
import { acceptDisclaimerAction } from "../actions";

export function OnboardingForm() {
  const [checked, setChecked] = useState(false);
  const [pending, start] = useActionTransition();
  const toast = useToast();
  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await acceptDisclaimerAction(checked);
          if (res && !res.ok) toast.error(res.error);
        });
      }}
    >
      <Checkbox label={<strong className="font-semibold">{DISCLAIMER_ACK}</strong>} checked={checked} onChange={(e) => setChecked(e.target.checked)} required />
      <Button type="submit" size="lg" className="w-full" disabled={!checked} loading={pending}>
        Continue
      </Button>
    </form>
  );
}
