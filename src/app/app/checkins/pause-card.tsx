"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AirplaneTilt } from "@/components/ui/icons";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import type { ActionResult } from "@/lib/utils";
import { pauseCheckinsAction, resumeCheckinsAction } from "../actions";

export function PauseCard({ pausedUntil, min, max }: { pausedUntil: string | null; min: string; max: string }) {
  const [until, setUntil] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (action: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(res.message ?? "Saved.");
        setUntil("");
        router.refresh();
      } else {
        setError(res.fieldErrors?.until);
        toast.error(res.error);
      }
    });

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <AirplaneTilt className="size-5 text-primary-ink" aria-hidden /> Going away?
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          {pausedUntil ? (
            <>
              Check-ins are paused until <strong className="text-text">{pausedUntil}</strong>. We won&apos;t contact you or your trusted people before then.
            </>
          ) : (
            "If you'll be out of reach, on a long trip or in hospital, tell us when you'll be back. We won't ask before then. Up to 6 months."
          )}
        </p>
      </div>
      {pausedUntil ? (
        <Button variant="secondary" loading={pending} onClick={() => run(resumeCheckinsAction)}>
          I&apos;m back, start again
        </Button>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => pauseCheckinsAction({ until }));
          }}
        >
          <Field label="I'll be back on" htmlFor="until" error={error} className="sm:w-60">
            <Input
              {...fieldAria("until", error)}
              type="date"
              min={min}
              max={max}
              value={until}
              onChange={(e) => {
                setUntil(e.target.value);
                setError(undefined);
              }}
            />
          </Field>
          <Button type="submit" variant="secondary" loading={pending} disabled={!until}>
            Pause check-ins
          </Button>
        </form>
      )}
    </Card>
  );
}
