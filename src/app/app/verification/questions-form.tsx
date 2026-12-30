"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus, Trash } from "@/components/ui/icons";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { SUGGESTED_QUESTIONS } from "@/lib/answers";
import { useActionTransition } from "@/lib/use-action-transition";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-guard";
import { securityQuestionsSchema } from "@/lib/validation";
import { saveQuestionsAction } from "../actions";

type Values = z.input<typeof securityQuestionsSchema>;

export function QuestionsForm({ existing }: { existing: string[] }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const initial = (existing.length >= 3 ? existing : SUGGESTED_QUESTIONS.slice(0, 3)).map((question) => ({ question, answer: "" }));
  const { register, control, handleSubmit, reset, formState: { errors, isDirty } } = useForm<Values>({
    resolver: zodResolver(securityQuestionsSchema),
    defaultValues: { items: initial, passphrase: "" },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  useUnsavedChangesGuard(isDirty && !pending);

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await saveQuestionsAction(v);
          if (!res.ok) return toast.error(res.error);
          toast.success(res.message ?? "Saved.");
          reset({ items: v.items.map((i) => ({ question: i.question, answer: "" })), passphrase: "" });
          router.refresh();
        }),
      )}
    >
      <datalist id="question-suggestions">
        {SUGGESTED_QUESTIONS.map((q) => (
          <option key={q} value={q} />
        ))}
      </datalist>
      {fields.map((f, i) => (
        <Card key={f.id} className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Question {i + 1}</h2>
            {fields.length > 3 && (
              <Button type="button" variant="ghost" size="sm" className="text-danger" onClick={() => remove(i)} aria-label={`Remove question ${i + 1}`}>
                <Trash className="size-4" aria-hidden /> Remove
              </Button>
            )}
          </div>
          <Field label="Question" htmlFor={`q-${i}`} help="Pick a suggestion or write your own." error={errors.items?.[i]?.question?.message}>
            <Input {...fieldAria(`q-${i}`, errors.items?.[i]?.question?.message, true)} list="question-suggestions" {...register(`items.${i}.question`)} />
          </Field>
          <Field label="Answer" htmlFor={`a-${i}`} error={errors.items?.[i]?.answer?.message}>
            <Input {...fieldAria(`a-${i}`, errors.items?.[i]?.answer?.message)} autoComplete="off" spellCheck={false} {...register(`items.${i}.answer`)} />
          </Field>
        </Card>
      ))}
      {errors.items?.root?.message && <p role="alert" className="text-sm font-medium text-danger">{errors.items.root.message}</p>}
      {fields.length < 5 && (
        <Button type="button" variant="secondary" onClick={() => append({ question: SUGGESTED_QUESTIONS[fields.length] ?? "", answer: "" })}>
          <Plus className="size-5" aria-hidden /> Add a question
        </Button>
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Shared passphrase</h2>
        <p className="text-[14px] text-muted">
          Optional but recommended. A phrase only the people closest to you know, like a saying from home. Tell it to them in person, never by text.
        </p>
        <Field label="Passphrase" htmlFor="passphrase" optional error={errors.passphrase?.message}>
          <Input {...fieldAria("passphrase", errors.passphrase?.message)} autoComplete="off" spellCheck={false} {...register("passphrase")} />
        </Field>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" loading={pending}>
          Save questions
        </Button>
      </div>
    </form>
  );
}
