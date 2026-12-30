"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { loginSchema } from "@/lib/validation";
import { signInAction } from "../actions";

type Values = z.infer<typeof loginSchema>;

export function LoginForm({ next }: { next?: string }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({ resolver: zodResolver(loginSchema) });

  const onSubmit = (values: Values) =>
    start(async () => {
      const res = await signInAction(values, next);
      if (res && !res.ok) {
        toast.error(res.error);
        Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      }
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input {...fieldAria("email", errors.email?.message)} type="email" autoComplete="email" inputMode="email" {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message}>
        <Input {...fieldAria("password", errors.password?.message)} type="password" autoComplete="current-password" {...register("password")} />
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="py-2 text-sm font-semibold text-primary-ink underline-offset-4 hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Log in
      </Button>
    </form>
  );
}
