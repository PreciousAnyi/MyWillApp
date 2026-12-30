import type { ReactNode } from "react";

type Art = "assets" | "people" | "checkins" | "shield" | "letter";

function Illustration({ art }: { art: Art }) {
  const common = { stroke: "var(--primary)", strokeWidth: 2.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 120 96" className="h-24 w-30" aria-hidden="true">
      <ellipse cx="60" cy="86" rx="40" ry="6" fill="var(--surface-2)" />
      {art === "assets" && (
        <>
          <rect x="30" y="24" width="60" height="50" rx="8" fill="var(--accent-soft)" {...common} />
          <path d="M30 40h60M48 24v-6a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v6" fill="none" {...common} />
          <circle cx="60" cy="56" r="7" fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.5} />
        </>
      )}
      {art === "people" && (
        <>
          <circle cx="46" cy="34" r="10" fill="var(--accent-soft)" {...common} />
          <circle cx="76" cy="38" r="8" fill="var(--primary-soft)" {...common} />
          <path d="M28 72c2-12 10-18 18-18s16 6 18 18M64 72c1-9 6-14 12-14s11 5 12 14" fill="none" {...common} />
        </>
      )}
      {art === "checkins" && (
        <>
          <circle cx="60" cy="46" r="26" fill="var(--primary-soft)" {...common} />
          <path d="M48 46l8 8 16-16" stroke="var(--accent)" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {art === "letter" && (
        <>
          <rect x="26" y="26" width="68" height="48" rx="8" fill="var(--accent-soft)" {...common} />
          <path d="M28 31l32 24 32-24" fill="none" {...common} />
          <path d="M60 70c-7-5-10-8-10-12a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 4-3 7-10 12z" fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" />
        </>
      )}
      {art === "shield" && (
        <>
          <path d="M60 14l26 10v20c0 18-12 30-26 36-14-6-26-18-26-36V24z" fill="var(--primary-soft)" {...common} />
          <path d="M60 32c6 6 8 14 0 26-8-12-6-20 0-26z" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2.5} />
        </>
      )}
    </svg>
  );
}

export function EmptyState({ art, title, body, action }: { art: Art; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface px-6 py-10 text-center">
      <Illustration art={art} />
      <h2 className="mt-4 text-xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
