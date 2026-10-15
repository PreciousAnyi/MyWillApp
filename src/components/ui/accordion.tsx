import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Accessible, JavaScript-free accordion built on <details>/<summary>. */
export function Accordion({ items }: { items: Array<{ q: string; a: ReactNode; id?: string }> }) {
  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-card">
      {items.map((item, i) => (
        <details key={item.q} id={item.id} className="group" open={i === 0}>
          <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[16px] font-semibold">
            <h3 className="font-sans text-[16px] font-semibold">{item.q}</h3>
            <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="px-5 pb-5 text-[15px] leading-relaxed text-muted">{item.a}</div>
        </details>
      ))}
    </div>
  );
}
