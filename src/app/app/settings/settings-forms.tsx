"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { SignOut } from "@/components/ui/icons";
import { Field, fieldAria, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { changePasswordSchema, profileSchema } from "@/lib/validation";
import { changePasswordAction, deleteAccountAction, saveProfileAction, signOutEverywhereAction } from "../actions";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const { register, handleSubmit, setError, formState: { errors, isDirty } } = useForm<z.input<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName, phone },
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await saveProfileAction(v);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as "fullName" | "phone", { message: m }));
            return;
          }
          toast.success(res.message ?? "Saved.");
          router.refresh();
        }),
      )}
    >
      <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message}>
        <Input {...fieldAria("fullName", errors.fullName?.message)} autoComplete="name" {...register("fullName")} />
      </Field>
      <Field label="Phone number" htmlFor="phone" optional help="With country code. Used for SMS check-ins on the Family plan." error={errors.phone?.message}>
        <Input {...fieldAria("phone", errors.phone?.message, true)} type="tel" inputMode="tel" autoComplete="tel" placeholder="+44 7700 900123" {...register("phone")} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending} disabled={!isDirty}>
          Save profile
        </Button>
      </div>
    </form>
  );
}

export function ChangePasswordForm() {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<z.input<typeof changePasswordSchema>>({
    resolver: zodResolver(changePasswordSchema),
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await changePasswordAction(v);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as "password", { message: m }));
            return;
          }
          toast.success(res.message ?? "Password changed.");
          reset();
        }),
      )}
    >
      <Field label="New password" htmlFor="new-password" help="At least 10 characters." error={errors.password?.message}>
        <Input {...fieldAria("new-password", errors.password?.message, true)} type="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Field label="Type it again" htmlFor="confirm-password" error={errors.confirm?.message}>
        <Input {...fieldAria("confirm-password", errors.confirm?.message)} type="password" autoComplete="new-password" {...register("confirm")} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Change password
        </Button>
      </div>
    </form>
  );
}

export function SignOutEverywhere() {
  const [pending, start] = useActionTransition();
  return (
    <Button variant="secondary" loading={pending} onClick={() => start(async () => void (await signOutEverywhereAction()))}>
      <SignOut className="size-4" aria-hidden /> Sign out everywhere
    </Button>
  );
}

export function DangerZone() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [pending, start] = useActionTransition();
  const toast = useToast();
  return (
    <Card className="space-y-3 border-danger/40">
      <h2 className="text-lg font-semibold text-danger">Delete account</h2>
      <p className="text-[15px] text-muted">
        Permanently deletes your account, every asset, document, trusted person, question and check-in. Your trusted people will no longer be contacted. This can&apos;t be undone.
      </p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete my account
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete everything?"
        description="Type DELETE below to permanently remove your account and all your data."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={text !== "DELETE"}
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteAccountAction(text);
                  if (res && !res.ok) toast.error(res.error);
                })
              }
            >
              Delete forever
            </Button>
          </>
        }
      >
        <Field label="Type DELETE to confirm" htmlFor="delete-confirm">
          <Input id="delete-confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCapitalize="characters" />
        </Field>
      </Dialog>
    </Card>
  );
}
