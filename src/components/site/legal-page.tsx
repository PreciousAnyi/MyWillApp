import type { ReactNode } from "react";

export interface LegalSection {
  heading: string;
  body: ReactNode;
}

export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-4xl font-semibold sm:text-5xl">{title}</h1>
      <p className="mt-3 text-[14px] text-muted">Last updated {updated}</p>
      <div className="mt-8 text-[16px] leading-relaxed text-muted">{intro}</div>
      <div className="mt-10 space-y-10">
        {sections.map((s, i) => (
          <section key={s.heading} aria-labelledby={`s${i}`}>
            <h2 id={`s${i}`} className="text-xl font-semibold text-text">
              {i + 1}. {s.heading}
            </h2>
            <div className="mt-3 space-y-3 text-[16px] leading-relaxed text-muted [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-text [&_ul]:space-y-1.5">
              {s.body}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}
