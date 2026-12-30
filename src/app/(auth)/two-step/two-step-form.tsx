"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useActionTransition } from "@/lib/use-action-transition";
import { secondStepAction } from "../actions";

export function TwoStepForm({ next }: { next: string }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useActionTransition();
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await secondStepAction(code, next);
          if (res && !res.ok) {
            setError(res.error);
            setCode("");
          }
        });
      }}
    >
      <Field label="6-digit code" htmlFor="code" error={error}>
        <Input
          {...fieldAria("code", error)}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={7}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(undefined);
          }}
          className="text-center text-2xl font-semibold tracking-[0.3em]"
        />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Continue
      </Button>
    </form>
  );
}
