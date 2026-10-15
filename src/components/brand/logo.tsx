import { cn } from "@/lib/utils";

/**
 * Logomark: a shield (protection) holding a leaf (family, growth).
 * The same paths are used by scripts/generate-icons.ts for the favicon and PWA icons.
 */
export const LOGOMARK_PATHS = {
  shield: "M32 4 54 12v17c0 15.5-9.4 26.3-22 31-12.6-4.7-22-15.5-22-31V12z",
  leaf: "M32 17c8.5 6.2 11.8 15.6 0 30-11.8-14.4-8.5-23.8 0-30z",
  vein: "M32 24v21",
};

export function Logomark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path d={LOGOMARK_PATHS.shield} fill="var(--primary, #1F4D3A)" />
      <path d={LOGOMARK_PATHS.leaf} fill="#C8962E" />
      <path d={LOGOMARK_PATHS.vein} stroke="var(--primary, #1F4D3A)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * "MyWillApp" in Fraunces 700 with "Will" in accent gold. Rendered as SVG text so it
 * behaves as a logotype (one accessible name, no stray contrast warnings on the gold).
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Logomark className="size-8" />
      <svg viewBox="0 0 148 30" className="h-[26px] w-auto" role="img" aria-label="MyWillApp">
        <text x="0" y="23" fontFamily="var(--font-fraunces), Georgia, serif" fontWeight="700" fontSize="25" letterSpacing="-0.3">
          <tspan fill="var(--text)">My</tspan>
          <tspan fill="#C8962E">Will</tspan>
          <tspan fill="var(--text)">App</tspan>
        </text>
      </svg>
    </span>
  );
}
