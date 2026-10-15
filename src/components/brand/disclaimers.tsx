import { KeyRound, Scale } from "lucide-react";
import { LEGAL_DISCLAIMER, NO_SECRETS_WARNING } from "@/config/brand";
import { cn } from "@/lib/utils";

/** The "not a legal will" disclaimer. Exact copy lives in src/config/brand.ts. */
export function LegalDisclaimer({ variant = "card", className }: { variant?: "card" | "inline" | "subtle"; className?: string }) {
  if (variant === "inline" || variant === "subtle") {
    return (
      <p className={cn("flex items-start gap-2 text-[13px] leading-relaxed", variant === "subtle" ? "text-muted" : "text-text", className)}>
        <Scale className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <span>{LEGAL_DISCLAIMER}</span>
      </p>
    );
  }
  return (
    <div
      role="note"
      aria-label="Legal disclaimer"
      className={cn("flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-[14px] leading-relaxed", className)}
    >
      <Scale className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden />
      <p>
        <strong className="font-semibold">Please note: </strong>
        {LEGAL_DISCLAIMER}
      </p>
    </div>
  );
}

/** Shown on every asset form. */
export function NoSecretsWarning({ className }: { className?: string }) {
  return (
    <div role="note" className={cn("flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger-soft p-4 text-[14px] leading-relaxed", className)}>
      <KeyRound className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
      <p className="font-medium">{NO_SECRETS_WARNING}</p>
    </div>
  );
}
