"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { DISCLAIMER_ACK } from "@/config/brand";
import { useActionTransition } from "@/lib/use-action-transition";
import { signupSchema } from "@/lib/validation";
import { signUpAction } from "../actions";

type Values = z.input<typeof signupSchema>;

export function SignupForm() {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({ resolver: zodResolver(signupSchema) });

  const onSubmit = (values: Values) =>
    start(async () => {
      const res = await signUpAction(values);
      if (!res.ok) {
        toast.error(res.error);
        Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
        return;
      }
      router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Your full name" htmlFor="fullName" error={errors.fullName?.message}>
        <Input {...fieldAria("fullName", errors.fullName?.message)} autoComplete="name" {...register("fullName")} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input {...fieldAria("email", errors.email?.message)} type="email" autoComplete="email" inputMode="email" {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" help="At least 10 characters. A short sentence works well." error={errors.password?.message}>
        <Input {...fieldAria("password", errors.password?.message, true)} type="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <div>
        <Checkbox label={<strong className="font-semibold">{DISCLAIMER_ACK}</strong>} aria-invalid={errors.acknowledge ? true : undefined} {...register("acknowledge")} />
        {errors.acknowledge && (
          <p role="alert" className="text-[13px] font-medium text-danger">
            {errors.acknowledge.message}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Create my account
      </Button>
    </form>
  );
}
