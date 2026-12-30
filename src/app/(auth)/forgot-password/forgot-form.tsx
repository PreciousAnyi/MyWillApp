"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { EnvelopeSimpleOpen } from "@/components/ui/icons";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { forgotSchema } from "@/lib/validation";
import { forgotPasswordAction } from "../actions";

type Values = z.infer<typeof forgotSchema>;

export function ForgotForm() {
  const [pending, start] = useActionTransition();
  const [sent, setSent] = useState(false);
  const toast = useToast();
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(forgotSchema) });

  if (sent) {
    return (
      <div role="status" className="flex gap-3 rounded-2xl bg-primary-soft p-4 text-[15px]">
        <EnvelopeSimpleOpen className="size-5 shrink-0 text-primary-ink" aria-hidden />
        <p>If an account exists for that email, we&apos;ve sent a reset link. It may take a minute. Check your spam folder too.</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await forgotPasswordAction(v);
          if (res.ok) setSent(true);
          else toast.error(res.error);
        }),
      )}
    >
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input {...fieldAria("email", errors.email?.message)} type="email" autoComplete="email" inputMode="email" {...register("email")} />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Send reset link
      </Button>
    </form>
  );
}
