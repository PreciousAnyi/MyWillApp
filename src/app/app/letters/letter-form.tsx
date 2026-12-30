"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { NoSecretsWarning } from "@/components/brand/disclaimers";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, fieldAria, Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-guard";
import { letterSchema, type LetterInput } from "@/lib/validation";
import { saveLetterAction } from "../actions";

interface Props {
  id: string | null;
  defaults: LetterInput;
  people: Array<{ id: string; fullName: string; relationship: string }>;
}

export function LetterForm({ id, defaults, people }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useActionTransition();
  const { register, handleSubmit, setError, watch, formState: { errors, isDirty, isSubmitSuccessful } } = useForm<LetterInput>({
    resolver: zodResolver(letterSchema),
    defaultValues: defaults,
  });
  useUnsavedChangesGuard(isDirty && !isSubmitSuccessful && !pending);
  const length = watch("body")?.length ?? 0;

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await saveLetterAction(id, v);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as keyof LetterInput, { message: m }));
            return;
          }
          toast.success(res.message ?? "Saved.");
          router.push("/app/letters");
          router.refresh();
        }),
      )}
    >
      <Card className="space-y-5">
        <Field label="Who is it for?" htmlFor="to" error={errors.to?.message} help={people.length === 0 ? undefined : "Nobody else will know this letter exists."}>
          <Select {...fieldAria("to", errors.to?.message, people.length > 0)} {...register("to")}>
            <option value="" disabled>
              Choose someone
            </option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.relationship})
              </option>
            ))}
            <option value="all">All my beneficiaries</option>
          </Select>
        </Field>
        {people.length === 0 && (
          <p className="text-[14px] text-muted">
            You have no beneficiaries yet.{" "}
            <Link href="/app/trustees" className="font-semibold text-primary-ink underline">
              Add one
            </Link>{" "}
            and this letter will reach them.
          </p>
        )}
        <Field label="Title" htmlFor="title" error={errors.title?.message}>
          <Input {...fieldAria("title", errors.title?.message)} placeholder="e.g. For your wedding day" autoComplete="off" {...register("title")} />
        </Field>
        <Field label="Your letter" htmlFor="body" error={errors.body?.message} help={length > 18_000 ? `${(20_000 - length).toLocaleString("en-NG")} characters left` : "Take your time. You can come back and change it."}>
          <Textarea {...fieldAria("body", errors.body?.message, true)} rows={14} className="min-h-72" placeholder="My dear…" {...register("body")} />
        </Field>
      </Card>
      <NoSecretsWarning />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={() => router.push("/app/letters")}>
          Cancel
        </Button>
        <Button type="submit" size="lg" loading={pending}>
          Save letter
        </Button>
      </div>
    </form>
  );
}
