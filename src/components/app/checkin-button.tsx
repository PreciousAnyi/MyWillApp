"use client";

import { useState } from "react";
import { checkinAction } from "@/app/app/actions";
import { Heartbeat } from "@/components/ui/icons";
import { useActionTransition } from "@/lib/use-action-transition";
import { cn } from "@/lib/utils";
import { Spinner } from "../ui/button";
import { useToast } from "../ui/toast";

export function CheckinButton({ nextDue }: { nextDue: string }) {
  const [pending, start] = useActionTransition();
  const [due, setDue] = useState(nextDue);
  const [done, setDone] = useState(false);
  const toast = useToast();

  return (
    <div className="flex flex-col items-center gap-3 sm:items-start">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await checkinAction();
            if (res.ok) {
              setDue(res.data?.nextDue ?? due);
              setDone(true);
              toast.success(res.message ?? "Checked in.");
            } else toast.error(res.error);
          })
        }
        className={cn(
          "inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl px-8 text-lg font-semibold shadow-card transition-colors duration-150 sm:w-auto",
          done ? "bg-success text-white dark:text-[#09090b]" : "bg-primary text-primary-fg hover:bg-primary-hover",
        )}
      >
        {pending ? <Spinner className="size-6" /> : <Heartbeat className="size-6" aria-hidden />}
        {done ? "Thank you, you're checked in" : "I'm okay"}
      </button>
      <p className="text-[14px] text-muted" aria-live="polite">
        Next check-in due <strong className="text-text">{due}</strong>
      </p>
    </div>
  );
}
