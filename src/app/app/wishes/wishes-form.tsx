"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, fieldAria, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-guard";
import { WISH_FIELDS, wishesSchema, type WishesInput, type WishKey } from "@/lib/wishes";
import { saveWishesAction } from "../actions";

export function WishesForm({ defaults }: { defaults: WishesInput }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const { register, handleSubmit, setError, reset, formState: { errors, isDirty } } = useForm<WishesInput>({
    resolver: zodResolver(wishesSchema),
    defaultValues: defaults,
  });
  useUnsavedChangesGuard(isDirty && !pending);
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await saveWishesAction(v);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as WishKey, { message: m }));
            return;
          }
          toast.success(res.message ?? "Saved.");
          reset(v);
          router.refresh();
        }),
      )}
    >
      <Card className="space-y-6">
        {WISH_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} htmlFor={f.key} optional help={f.help} error={errors[f.key]?.message}>
            <Textarea {...fieldAria(f.key, errors[f.key]?.message, true)} rows={3} className="min-h-24" placeholder={f.placeholder} {...register(f.key)} />
          </Field>
        ))}
      </Card>
      <div className="flex justify-end">
        <Button type="submit" size="lg" loading={pending} disabled={!isDirty}>
          Save my wishes
        </Button>
      </div>
    </form>
  );
}
