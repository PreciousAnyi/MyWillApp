"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Lock } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import type { Channel } from "@/config/plans";
import { useActionTransition } from "@/lib/use-action-transition";
import { cn } from "@/lib/utils";
import { CHECKIN_INTERVALS, GRACE_PERIODS } from "@/lib/validation";
import { saveCheckinSettingsAction } from "../actions";

const CHANNELS: Array<{ value: Channel; label: string }> = [
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "whatsapp", label: "WhatsApp" },
];

function Choice({ name, value, checked, onChange, label }: { name: string; value: number; checked: boolean; onChange: () => void; label: string }) {
  return (
    <label
      className={cn(
        "flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border px-3 text-[15px] font-semibold transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
        checked ? "border-primary bg-primary-soft text-primary-ink" : "border-border bg-surface text-muted hover:text-text",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      {label}
    </label>
  );
}

export function CheckinSettingsForm(props: { intervalDays: number; graceDays: number; channels: Channel[]; allowedChannels: Channel[]; hasPhone: boolean; live: { sms: boolean; whatsapp: boolean } }) {
  const [interval, setInterval] = useState(props.intervalDays);
  const [grace, setGrace] = useState(props.graceDays);
  const [channels, setChannels] = useState<Channel[]>(props.channels);
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const dirty = interval !== props.intervalDays || grace !== props.graceDays || channels.join() !== props.channels.join();

  return (
    <Card>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await saveCheckinSettingsAction({ intervalDays: interval, graceDays: grace, channels });
            if (res.ok) {
              toast.success(res.message ?? "Saved.");
              router.refresh();
            } else toast.error(res.error);
          });
        }}
      >
        <fieldset>
          <legend className="text-lg font-semibold">How often should we check in?</legend>
          <div className="mt-3 flex gap-2">
            {CHECKIN_INTERVALS.map((d) => (
              <Choice key={d} name="interval" value={d} checked={interval === d} onChange={() => setInterval(d)} label={`${d} days`} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-semibold">Grace period</legend>
          <p className="mt-1 text-[14px] text-muted">How long we keep reminding you before contacting your trusted people.</p>
          <div className="mt-3 flex gap-2">
            {GRACE_PERIODS.map((d) => (
              <Choice key={d} name="grace" value={d} checked={grace === d} onChange={() => setGrace(d)} label={`${d} days`} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-semibold">How should we reach you?</legend>
          <div className="mt-3 space-y-1">
            {CHANNELS.map((c) => {
              const allowed = props.allowedChannels.includes(c.value);
              const live = c.value === "email" || props.live[c.value];
              return (
                <label key={c.value} className={cn("flex min-h-11 items-center gap-3 text-[15px]", allowed ? "cursor-pointer" : "text-muted")}>
                  <input
                    type="checkbox"
                    className="size-5 accent-[var(--primary)]"
                    disabled={!allowed || c.value === "email" || (!live && !channels.includes(c.value))}
                    checked={channels.includes(c.value)}
                    onChange={(e) => setChannels((all) => (e.target.checked ? [...all, c.value] : all.filter((x) => x !== c.value)))}
                  />
                  {c.label}
                  {c.value === "email" && <span className="text-[13px] text-muted">(always on)</span>}
                  {!live && allowed && <span className="text-[13px] text-muted">(coming soon)</span>}
                  {!allowed && (
                    <span className="inline-flex items-center gap-1 text-[13px]">
                      <Lock className="size-3.5" aria-hidden /> Family plan
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          {!props.hasPhone && props.live.sms && props.allowedChannels.includes("sms") && (
            <p className="mt-2 text-[14px] text-muted">
              <Link href="/app/settings" className="font-semibold text-primary-ink underline">
                Add your phone number
              </Link>{" "}
              to get SMS reminders.
            </p>
          )}
        </fieldset>
        <div className="flex justify-end">
          <Button type="submit" loading={pending} disabled={!dirty}>
            Save settings
          </Button>
        </div>
      </form>
    </Card>
  );
}
