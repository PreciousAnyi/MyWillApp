"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { ShieldCheck } from "@/components/ui/icons";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { confirmTwoStepAction, startTwoStepAction, turnOffTwoStepAction } from "../actions";

export function TwoStepCard({ on }: { on: boolean }) {
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();

  const close = () => {
    setSetup(null);
    setTurningOff(false);
    setCode("");
    setError(undefined);
  };
  const submit = () =>
    start(async () => {
      const res = setup ? await confirmTwoStepAction(setup.factorId, code) : await turnOffTwoStepAction(code);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Saved.");
      close();
      router.refresh();
    });

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="size-5 text-primary-ink" aria-hidden /> Two-step sign-in
        </h2>
        <Badge tone={on ? "success" : "neutral"}>{on ? "On" : "Off"}</Badge>
      </div>
      <p className="text-[15px] text-muted">
        {on
          ? "We ask for a code from your phone every time you log in, so your password alone isn't enough."
          : "Add a code from your phone when you log in. Even someone who knows your password can't get in. You'll need an app such as Google Authenticator."}
      </p>
      {on ? (
        <Button variant="secondary" onClick={() => setTurningOff(true)}>
          Turn off
        </Button>
      ) : (
        <Button
          loading={pending && !setup}
          onClick={() =>
            start(async () => {
              const res = await startTwoStepAction();
              if (res.ok && res.data) setSetup(res.data);
              else if (!res.ok) toast.error(res.error);
            })
          }
        >
          Turn on
        </Button>
      )}

      <Dialog
        open={Boolean(setup) || turningOff}
        onClose={close}
        title={setup ? "Set up two-step sign-in" : "Turn off two-step sign-in?"}
        description={setup ? "Scan this with your authenticator app, then type the 6 numbers it shows." : "Your password alone will be enough to log in. Type a code from your app to confirm."}
      >
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {setup && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qr} alt="Code to scan with your authenticator app" width={200} height={200} className="mx-auto rounded-xl bg-white p-3" />
              <details className="text-[14px] text-muted">
                <summary className="cursor-pointer py-2 font-semibold text-primary-ink">Can&apos;t scan it? Type this key instead</summary>
                <code className="mt-1 block select-all break-all rounded-xl bg-surface-2 p-3 text-text">{setup.secret}</code>
              </details>
            </>
          )}
          <Field label="6-digit code" htmlFor="two-step-code" error={error}>
            <Input
              {...fieldAria("two-step-code", error)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(undefined);
              }}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant={setup ? "primary" : "danger"} loading={pending}>
              {setup ? "Turn on" : "Turn off"}
            </Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}
