"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { resetSchema } from "@/lib/validation";
import { resetPasswordAction } from "../actions";

type Values = z.infer<typeof resetSchema>;

export function ResetForm() {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({ resolver: zodResolver(resetSchema) });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await resetPasswordAction(v);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
            return;
          }
          toast.success("Your password has been updated.");
          router.push("/app");
        }),
      )}
    >
      <Field label="New password" htmlFor="password" error={errors.password?.message}>
        <Input {...fieldAria("password", errors.password?.message)} type="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Field label="Type it again" htmlFor="confirm" error={errors.confirm?.message}>
        <Input {...fieldAria("confirm", errors.confirm?.message)} type="password" autoComplete="new-password" {...register("confirm")} />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Save new password
      </Button>
    </form>
  );
}
