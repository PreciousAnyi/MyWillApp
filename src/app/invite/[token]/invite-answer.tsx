"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { answerInviteAction } from "./actions";

export function InviteAnswer({ token, answered }: { token: string; answered: "accepted" | "declined" | null }) {
  const [pending, start] = useActionTransition();
  const [choice, setChoice] = useState<boolean | null>(null);
  const toast = useToast();
  const router = useRouter();
  const answer = (accepted: boolean) => {
    setChoice(accepted);
    start(async () => {
      const res = await answerInviteAction(token, accepted);
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  };
  if (answered) {
    return (
      <Button variant="ghost" size="sm" className="mt-4 text-muted" loading={pending} onClick={() => answer(answered === "declined")}>
        {answered === "accepted" ? "I've changed my mind" : "Actually, I'd like to help"}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button size="lg" className="flex-1" loading={pending && choice === true} disabled={pending} onClick={() => answer(true)}>
        Yes, I&apos;m happy to help
      </Button>
      <Button size="lg" variant="secondary" className="flex-1" loading={pending && choice === false} disabled={pending} onClick={() => answer(false)}>
        I can&apos;t take this on
      </Button>
    </div>
  );
}
