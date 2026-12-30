"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { CheckCircle, Clock, EnvelopeSimple, PaperPlaneTilt, PencilSimple, Phone, Plus, Trash, XCircle } from "@/components/ui/icons";
import { Field, fieldAria, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatPhone } from "@/lib/phone";
import { useActionTransition } from "@/lib/use-action-transition";
import { TRUSTEE_ROLES, trusteeSchema } from "@/lib/validation";
import { deleteTrusteeAction, inviteTrusteeAction, saveTrusteeAction } from "../actions";

type Values = z.input<typeof trusteeSchema>;
interface TrusteeRow {
  id: string;
  fullName: string;
  relationship: string;
  phoneE164: string;
  email: string;
  role: "beneficiary" | "verifier" | "both";
  inviteStatus: "none" | "invited" | "accepted" | "declined";
  invitedAt: string | null;
}

const roleLabel = (r: string) => TRUSTEE_ROLES.find((x) => x.value === r)?.label ?? r;

export function TrusteesManager({ trustees, maxTrustees, planName, emailRequired }: { trustees: TrusteeRow[]; maxTrustees: number; planName: string; emailRequired: boolean }) {
  const [editing, setEditing] = useState<TrusteeRow | "new" | null>(null);
  const [removing, setRemoving] = useState<TrusteeRow | null>(null);
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const atLimit = trustees.length >= maxTrustees;

  return (
    <>
      {trustees.length === 0 ? (
        <EmptyState
          art="people"
          title="Who would you want to know?"
          body="Choose someone calm and reliable: a spouse, a sibling, a grown-up child or a close friend."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-5" aria-hidden /> Add a trusted person
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {trustees.map((t) => (
            <li key={t.id}>
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{t.fullName}</h2>
                    <p className="text-[15px] text-muted">{t.relationship}</p>
                  </div>
                  <Badge tone={t.role === "verifier" ? "neutral" : "primary"}>{roleLabel(t.role)}</Badge>
                </div>
                <p className="mt-3 flex items-center gap-2 text-[14px] text-muted">
                  <Phone className="size-4" aria-hidden /> {formatPhone(t.phoneE164)}
                </p>
                {t.email && (
                  <p className="mt-1 flex items-center gap-2 break-all text-[14px] text-muted">
                    <EnvelopeSimple className="size-4 shrink-0" aria-hidden /> {t.email}
                  </p>
                )}
                <InviteLine trustee={t} />
                <div className="mt-4 flex gap-2">
                  <Button variant="secondary" size="sm" className="flex-1" onClick={() => setEditing(t)}>
                    <PencilSimple className="size-4" aria-hidden /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="text-danger" onClick={() => setRemoving(t)} aria-label={`Remove ${t.fullName}`}>
                    <Trash className="size-4" aria-hidden /> Remove
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {trustees.length > 0 &&
        (atLimit ? (
          <p className="text-[15px] text-muted">
            The {planName} plan includes {maxTrustees === 1 ? "1 trusted person" : `${maxTrustees} trusted people`}.{" "}
            <Link href="/app/plans" className="font-semibold text-primary-ink underline">
              Upgrade to add more
            </Link>
          </p>
        ) : (
          <Button variant="secondary" onClick={() => setEditing("new")}>
            <Plus className="size-5" aria-hidden /> Add another person
          </Button>
        ))}

      {editing && (
        <TrusteeDialog
          key={editing === "new" ? "new" : editing.id}
          trustee={editing === "new" ? null : editing}
          emailRequired={emailRequired}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      <Dialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.fullName ?? ""}?`}
        description="They won't be contacted if you stop responding. You can add them again later."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  if (!removing) return;
                  const res = await deleteTrusteeAction(removing.id);
                  if (res.ok) {
                    toast.success(res.message ?? "Removed.");
                    setRemoving(null);
                    router.refresh();
                  } else toast.error(res.error);
                })
              }
            >
              Remove
            </Button>
          </>
        }
      />
    </>
  );
}

function InviteLine({ trustee: t }: { trustee: TrusteeRow }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const ask = () =>
    start(async () => {
      const res = await inviteTrusteeAction(t.id);
      if (res.ok) toast.success(res.message ?? "Sent.");
      else toast.error(res.error);
      router.refresh();
    });
  const first = t.fullName.split(" ")[0];
  return (
    <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-surface-2 px-3 py-1 text-[14px]">
      {t.inviteStatus === "accepted" ? (
        <span className="inline-flex items-center gap-2 font-medium text-success">
          <CheckCircle className="size-4 shrink-0" aria-hidden /> {first} said yes
        </span>
      ) : t.inviteStatus === "declined" ? (
        <span className="inline-flex items-center gap-2 font-medium text-warning-text">
          <XCircle className="size-4 shrink-0" aria-hidden /> {first} can&apos;t take this on
        </span>
      ) : t.inviteStatus === "invited" ? (
        <>
          <span className="inline-flex items-center gap-2 text-muted">
            <Clock className="size-4 shrink-0" aria-hidden /> Asked {t.invitedAt}
          </span>
          <button type="button" onClick={ask} disabled={pending} className="min-h-11 font-semibold text-primary-ink hover:underline disabled:opacity-60">
            Ask again
          </button>
        </>
      ) : (
        <>
          <span className="text-muted">{first} doesn&apos;t know yet</span>
          <button type="button" onClick={ask} disabled={pending} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary-ink hover:underline disabled:opacity-60">
            <PaperPlaneTilt className="size-4" aria-hidden /> Ask if they&apos;re willing
          </button>
        </>
      )}
    </div>
  );
}

function TrusteeDialog({ trustee, emailRequired, onClose, onSaved }: { trustee: TrusteeRow | null; emailRequired: boolean; onClose: () => void; onSaved: () => void }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(trusteeSchema),
    defaultValues: trustee
      ? { fullName: trustee.fullName, relationship: trustee.relationship, phone: formatPhone(trustee.phoneE164), email: trustee.email, role: trustee.role }
      : { fullName: "", relationship: "", phone: "", email: "", role: "beneficiary" },
  });

  return (
    <Dialog open onClose={onClose} title={trustee ? "Edit trusted person" : "Add a trusted person"}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={handleSubmit((v) =>
          start(async () => {
            const res = await saveTrusteeAction(trustee?.id ?? null, v);
            if (!res.ok) {
              toast.error(res.error);
              Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
              return;
            }
            toast.success(trustee ? "Changes saved." : "Added. They won't be contacted unless you stop responding.");
            onSaved();
          }),
        )}
      >
        <Field label="Full name" htmlFor="t-fullName" error={errors.fullName?.message}>
          <Input {...fieldAria("t-fullName", errors.fullName?.message)} autoComplete="off" {...register("fullName")} />
        </Field>
        <Field label="Relationship to you" htmlFor="t-relationship" error={errors.relationship?.message}>
          <Input {...fieldAria("t-relationship", errors.relationship?.message)} placeholder="e.g. Wife, Brother, Daughter" {...register("relationship")} />
        </Field>
        <Field label="Phone number" htmlFor="t-phone" help="With country code, e.g. +44 7700 900123 or +234 803 123 4567" error={errors.phone?.message}>
          <Input {...fieldAria("t-phone", errors.phone?.message, true)} type="tel" inputMode="tel" autoComplete="off" placeholder="+234 803 123 4567" {...register("phone")} />
        </Field>
        <Field
          label="Email"
          htmlFor="t-email"
          optional={!emailRequired}
          help={emailRequired ? "Needed on the Free plan, as we reach trusted people by email." : undefined}
          error={errors.email?.message}
        >
          <Input {...fieldAria("t-email", errors.email?.message, emailRequired)} type="email" inputMode="email" autoComplete="off" {...register("email")} />
        </Field>
        <Field label="What should they be able to do?" htmlFor="t-role" error={errors.role?.message}>
          <Select {...fieldAria("t-role", errors.role?.message)} {...register("role")}>
            {TRUSTEE_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}: {r.help}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
