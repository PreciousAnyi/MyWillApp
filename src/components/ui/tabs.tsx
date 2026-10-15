"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

interface TabsProps<T extends string> {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; hint?: string }>;
  label: string;
  className?: string;
}

/** Segmented control following the WAI-ARIA tabs pattern (arrow keys move focus). */
export function Tabs<T extends string>({ value, onChange, options, label, className }: TabsProps<T>) {
  const id = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(e: KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : -1) + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex rounded-xl border border-border bg-surface p-1", className)}>
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${id}-${o.value}`}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors duration-150",
              selected ? "bg-primary text-primary-fg" : "text-muted hover:text-text",
            )}
          >
            {o.label}
            {o.hint && <span className={cn("ml-1.5 text-xs font-medium", selected ? "opacity-90" : "text-success")}>{o.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
