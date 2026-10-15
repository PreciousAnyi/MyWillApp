"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { resendVerificationAction } from "../actions";

export function ResendButton({ email }: { email: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      className="mt-6 w-full"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await resendVerificationAction(email);
          if (res.ok) toast.success(res.message ?? "Sent.");
          else toast.error(res.error);
        })
      }
    >
      Send the link again
    </Button>
  );
}
