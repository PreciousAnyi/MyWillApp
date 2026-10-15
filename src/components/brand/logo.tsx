import { useId } from "react";
import { cn } from "@/lib/utils";

export const LOGOMARK_PATHS = {
  shield: "M32 4 54 12v17c0 15.5-9.4 26.3-22 31-12.6-4.7-22-15.5-22-31V12z",
  leaf: "M32 17c8.5 6.2 11.8 15.6 0 30-11.8-14.4-8.5-23.8 0-30z",
  vein: "M32 24v21",
};

function AccentGradient({ id, units = "objectBoundingBox", ...coords }: { id: string; x1: number; y1: number; x2: number; y2: number; units?: "objectBoundingBox" | "userSpaceOnUse" }) {
  return (
    <defs>
      <linearGradient id={id} {...coords} gradientUnits={units}>
        <stop offset="0" stopColor="var(--accent-from, #C0263A)" />
        <stop offset="1" stopColor="var(--accent-to, #7A1626)" />
      </linearGradient>
    </defs>
  );
}

export function Logomark({ className, title }: { className?: string; title?: string }) {
  const gradient = useId();
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <AccentGradient id={gradient} x1={0} y1={0} x2={1} y2={1} />
      <path d={LOGOMARK_PATHS.shield} fill="var(--text, #1A1214)" />
      <path d={LOGOMARK_PATHS.leaf} fill={`url(#${gradient})`} />
      <path d={LOGOMARK_PATHS.vein} stroke="var(--text, #1A1214)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  const gradient = useId();
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Logomark className="size-8" />
      <svg viewBox="0 0 148 30" className="h-[26px] w-auto" role="img" aria-label="MyWillApp">
        <AccentGradient id={gradient} x1={34} y1={0} x2={80} y2={0} units="userSpaceOnUse" />
        <text x="0" y="23" fontFamily="var(--font-geist), ui-sans-serif, system-ui, sans-serif" fontWeight="600" fontSize="24" letterSpacing="-0.8">
          <tspan fill="var(--text)">My</tspan>
          <tspan fill={`url(#${gradient})`}>Will</tspan>
          <tspan fill="var(--text)">App</tspan>
        </text>
      </svg>
    </span>
  );
}
