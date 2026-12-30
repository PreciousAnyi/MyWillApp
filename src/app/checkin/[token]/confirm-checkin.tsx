"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle } from "@/components/ui/icons";
import { useActionTransition } from "@/lib/use-action-transition";
import { confirmCheckinAction } from "./actions";

export function ConfirmCheckin({ token }: { token: string }) {
  const [pending, start] = useActionTransition();
  const [result, setResult] = useState<{ ok: true; nextDue: string } | { ok: false; error: string } | null>(null);

  if (result?.ok) {
    return (
      <div role="status">
        <CheckCircle className="mx-auto mt-4 size-8 text-success" aria-hidden />
        <h1 className="mt-2 text-2xl font-semibold">Thank you. Glad you&apos;re well.</h1>
        <p className="mt-2 text-[15px] text-muted">
          Your timer has been reset. Next check-in due <strong className="text-text">{result.nextDue}</strong>.
        </p>
        <Link href="/app" className="mt-6 inline-flex min-h-11 items-center font-semibold text-primary-ink underline-offset-4 hover:underline">
          Open MyWillApp
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="mt-4 text-2xl font-semibold">Are you okay?</h1>
      <p className="mt-2 text-[15px] text-muted">Tap the button to let us know. No login needed.</p>
      {result && !result.ok && (
        <p role="alert" className="mt-4 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">
          {result.error}{" "}
          <Link href="/login" className="underline">
            Log in
          </Link>
        </p>
      )}
      <Button
        size="lg"
        className="mt-6 w-full min-h-14 text-lg"
        loading={pending}
        onClick={() =>
          start(async () => {
            const res = await confirmCheckinAction(token);
            setResult(res.ok ? { ok: true, nextDue: res.data?.nextDue ?? "" } : { ok: false, error: res.error });
          })
        }
      >
        I&apos;m okay
      </Button>
    </>
  );
}
