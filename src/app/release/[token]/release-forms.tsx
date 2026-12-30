"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { UploadSimple } from "@/components/ui/icons";
import { Field, Input } from "@/components/ui/input";
import { useActionTransition } from "@/lib/use-action-transition";
import { submitReleaseAnswersAction, submitReleaseEvidenceAction } from "./actions";

export function VerifyForm({ token, questions, hasPassphrase, attemptsUsed }: { token: string; questions: string[]; hasPassphrase: boolean; attemptsUsed: number }) {
  const [answers, setAnswers] = useState<string[]>(questions.map(() => ""));
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(5 - attemptsUsed);
  const [pending, start] = useActionTransition();
  const router = useRouter();

  return (
    <form
      className="space-y-4 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await submitReleaseAnswersAction({ token, answers, passphrase });
          if (res.ok) return router.refresh();
          setError(res.error);
          if (res.fieldErrors?.attemptsLeft) setLeft(Number(res.fieldErrors.attemptsLeft));
          else router.refresh();
        });
      }}
    >
      {questions.map((q, i) => (
        <Field key={i} label={q} htmlFor={`ans-${i}`}>
          <Input
            id={`ans-${i}`}
            autoComplete="off"
            spellCheck={false}
            required
            value={answers[i]}
            onChange={(e) => setAnswers((all) => all.map((a, j) => (j === i ? e.target.value : a)))}
          />
        </Field>
      ))}
      {hasPassphrase && (
        <Field label="Shared passphrase" htmlFor="pass" help="A phrase they shared with the people closest to them.">
          <Input id="pass" autoComplete="off" spellCheck={false} value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
        </Field>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft p-3 text-[15px] font-medium text-danger">
          {error} {left > 0 && left < 5 && `${left} ${left === 1 ? "attempt" : "attempts"} left.`}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Continue
      </Button>
    </form>
  );
}

function FilePick({ id, label, help, onPick, name }: { id: string; label: string; help: string; onPick: (n: string | null) => void; name: string | null }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">{label}</p>
      <label htmlFor={id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-[15px] hover:border-primary">
        <UploadSimple className="size-5 text-muted" aria-hidden />
        <span className="font-medium">{name ?? "Choose a file"}</span>
      </label>
      <p className="mt-1 text-[13px] text-muted">{help}</p>
      <input id={id} name={id} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(e) => onPick(e.target.files?.[0]?.name ?? null)} />
    </div>
  );
}

export function EvidenceForm({ token }: { token: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [doc, setDoc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useActionTransition();
  const router = useRouter();

  return (
    <form
      className="space-y-4 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        form.set("token", token);
        setError(null);
        start(async () => {
          const res = await submitReleaseEvidenceAction(form);
          if (res.ok) router.refresh();
          else setError(res.error);
        });
      }}
    >
      <FilePick id="photo" label="Photo of the owner" help="Any clear photo." onPick={setPhoto} name={photo} />
      <FilePick id="document" label="Burial notice, death certificate or obituary" help="A photo or scan is fine." onPick={setDoc} name={doc} />
      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft p-3 text-[15px] font-medium text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" loading={pending} disabled={!photo || !doc}>
        Submit for review
      </Button>
    </form>
  );
}
