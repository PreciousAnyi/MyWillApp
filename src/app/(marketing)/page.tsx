import type { Metadata } from "next";
import { headers } from "next/headers";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { Logomark } from "@/components/brand/logo";
import { PricingTable } from "@/components/site/pricing-table";
import { Accordion } from "@/components/ui/accordion";
import { ButtonLink } from "@/components/ui/button";
import { AirplaneTilt, ArrowRight, BellRinging, ClipboardText, CreditCard, DeviceMobile, EnvelopeSimple, HandHeart, Key, Lock, ShieldCheck, Users } from "@/components/ui/icons";
import { brand, LEGAL_DISCLAIMER } from "@/config/brand";
import { getCapabilities } from "@/server/capabilities";

export const metadata: Metadata = {
  title: { absolute: `${brand.name}: ${brand.tagline}` },
  alternates: { canonical: "/" },
};

const steps = [
  {
    Icon: ClipboardText,
    title: "List where your assets are",
    body: "Bank accounts, Opay, PiggyVest, Cowrywise, Bamboo, land, a house, a car, your business. Just where they are and how to claim them.",
  },
  {
    Icon: Users,
    title: "Choose who you trust",
    body: "A spouse, a brother, a grown-up child. They see nothing today. They only get access if something happens to you.",
  },
  {
    Icon: BellRinging,
    title: "We check in on you",
    body: "Every few months we ask, “Are you okay?” One tap and you're done. If you stop responding, they get access after verification.",
  },
];

const faq = [
  {
    id: "legal-will",
    q: "Is this a legal will?",
    a: (
      <>
        <p>
          <strong className="text-text">No.</strong> {LEGAL_DISCLAIMER}
        </p>
        <p className="mt-3">
          Think of {brand.name} as a safe, private notebook. It makes sure the people you trust know <em>what</em> you have and <em>where</em> it is. A will decides <em>who gets what</em>. Many people use both.
        </p>
      </>
    ),
  },
  {
    id: "pins",
    q: "Do you store my PINs or passwords?",
    a: (
      <p>
        Never. We don&apos;t ask for and won&apos;t accept PINs, passwords, card numbers, OTPs, BVN or NIN. If you type something that looks like a card number or BVN, we block it. Your loved ones don&apos;t need your PIN: banks and fintechs have a process for next of kin, and {brand.name} tells them where to start.
      </p>
    ),
  },
  {
    id: "access",
    q: "When do my trusted people get access?",
    a: (
      <p>
        Only when you stop responding to check-ins for the full period you chose (for example 90 days plus a 30-day grace period), and after they answer your security questions, upload supporting documents, and our team reviews the request. If two or more people are on your list, at least two of them must confirm. You can cancel everything at any time by tapping “I&apos;m okay”.
      </p>
    ),
  },
  {
    id: "travel",
    q: "What if I travel or lose my phone?",
    a: (
      <p>
        If you know you&apos;ll be out of reach, pause check-ins for up to 6 months. Otherwise we remind you several times before anything happens, and you can check in from any browser by logging in. Your trusted people get a heads-up first and are asked to contact you, so a busy month won&apos;t trigger anything.
      </p>
    ),
  },
  {
    id: "see-today",
    q: "Can my trusted people see my list today?",
    a: <p>No. You can ask whether they&apos;re willing to help, but we never tell them what you&apos;ve recorded. They only see your inventory after verification and approval, and only people you marked as beneficiaries can view it.</p>,
  },
  {
    id: "safe",
    q: "How do you keep my information safe?",
    a: (
      <p>
        Your assets, notes, letters and documents are encrypted before we store them, security answers are stored as one-way hashes we can&apos;t read, only you can download your documents, and every access is logged. We&apos;re honest about the limits: this is server-side encryption, not end-to-end. That&apos;s exactly why we never accept PINs or passwords.
      </p>
    ),
  },
  {
    id: "cost",
    q: "How much does it cost?",
    a: <p>The Free plan covers one trusted person and one asset, forever. Family and Legacy plans add more people, unlimited assets and letters, choosing who gets what, more ways to reach you, and document uploads. If a paid plan ends, nothing you saved is deleted.</p>,
  },
];

export default async function LandingPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const caps = getCapabilities();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      { "@type": "Question", name: "Is this a legal will?", acceptedAnswer: { "@type": "Answer", text: `No. ${LEGAL_DISCLAIMER}` } },
      {
        "@type": "Question",
        name: "Do you store my PINs or passwords?",
        acceptedAnswer: { "@type": "Answer", text: "Never. MyWillApp does not accept PINs, passwords, card numbers, OTPs, BVN or NIN." },
      },
    ],
  };

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 md:pt-16 lg:grid-cols-[1.15fr_1fr] lg:pb-20">
          <div className="animate-fade-up">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[13px] font-semibold text-muted">
              <HandHeart className="size-4 text-accent" aria-hidden /> For you and the people you love
            </p>
            <h1 className="text-[2.35rem] font-bold leading-[1.08] sm:text-5xl lg:text-[3.6rem]">
              Make sure your loved ones find <span className="text-primary-ink">what you worked for.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">
              Many of us keep our savings quiet: an Opay wallet here, a PiggyVest target there, a plot of land in the village. {brand.name} keeps a private list of where it all is, and makes sure the right people can find it if you&apos;re ever unable to tell them.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink prefetch={false} href="/signup" size="lg" className="w-full sm:w-auto">
                Get started free <ArrowRight className="size-5" aria-hidden />
              </ButtonLink>
              <ButtonLink prefetch={false} href="#how-it-works" size="lg" variant="secondary" className="w-full sm:w-auto">
                See how it works
              </ButtonLink>
            </div>
            <LegalDisclaimer className="mt-6 max-w-xl" />
          </div>

          <HeroCard />
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 border-y border-border bg-surface/60 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold sm:text-4xl">Three simple steps</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-[16px] text-muted">Ten quiet minutes today can save your loved ones years of searching.</p>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map(({ Icon, title, body }, i) => (
              <li key={title} className="rounded-2xl border border-border bg-surface p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="font-display grid size-10 place-items-center rounded-full bg-primary text-lg font-semibold text-primary-fg">{i + 1}</span>
                  <Icon className="size-6 text-accent" aria-hidden />
                </div>
                <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold sm:text-4xl">Why not just tell them?</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-muted">
              You could, and some people do. But many of us have good reasons to keep things private while we&apos;re here: family pressure, requests for money, or simply wanting peace. And plans change. You open a new account and forget to mention it.
            </p>
            <p className="mt-4 text-[16px] leading-relaxed text-muted">
              Too often, savings end up in dormant accounts and unclaimed investments simply because the people left behind never knew they existed. {brand.name} lets you stay private now and still be thoughtful for later.
            </p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {[
              { Icon: Lock, t: "Private while you're here", b: "Nobody sees your list. Not your trusted people, not anyone." },
              { Icon: Key, t: "No PINs, ever", b: "Record where an asset is, not the keys to it." },
              { Icon: ShieldCheck, t: "Careful verification", b: "Security questions, documents, two people confirming, and a human review." },
              { Icon: BellRinging, t: "You stay in control", b: "One tap on “I'm okay” cancels everything, any time." },
            ].map(({ Icon, t, b }) => (
              <li key={t} className="rounded-2xl border border-border bg-surface p-5 shadow-card">
                <Icon className="size-6 text-primary-ink" aria-hidden />
                <h3 className="mt-3 font-sans text-[16px] font-semibold">{t}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">{b}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-border bg-surface/60 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold sm:text-4xl">More than a list</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-[16px] text-muted">The things your family would wish they had asked you.</p>
          <ul className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { Icon: EnvelopeSimple, t: "Letters", b: "Write to each person in your own words. Only they will read it, and only if something happens to you." },
              { Icon: HandHeart, t: "Final wishes", b: "Your funeral, who to call, where the papers are and who should look after the children." },
              { Icon: Users, t: "Ask them first", b: "Find out if the people you've chosen are willing, without telling them what you own." },
              { Icon: AirplaneTilt, t: "Pause while you're away", b: "Long trip or hospital stay? Say when you'll be back and we'll hold the check-ins." },
              { Icon: DeviceMobile, t: "Nothing on your phone", b: "No app icon to find. Amounts stay hidden, and it signs you out when you stop using it." },
              { Icon: CreditCard, t: "A card for your wallet", b: "Print who to call in an emergency. It doesn't mention us or anything you own." },
            ].map(({ Icon, t, b }) => (
              <li key={t} className="flex gap-4">
                <Icon className="mt-1 size-6 shrink-0 text-primary-ink" aria-hidden />
                <div>
                  <h3 className="font-sans text-[17px] font-semibold">{t}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted">{b}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="faq" className="scroll-mt-20 py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold sm:text-4xl">Honest answers</h2>
          <div className="mt-10">
            <Accordion items={faq} />
          </div>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-20 border-t border-border bg-surface/60 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold sm:text-4xl">Simple pricing</h2>
          <p className="mx-auto mb-10 mt-3 max-w-xl text-center text-[16px] text-muted">Start free. Upgrade when your list of trusted people grows.</p>
          <PricingTable mode="marketing" caps={caps} />
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <Logomark className="mx-auto size-14" />
          <h2 className="mt-4 text-3xl font-semibold sm:text-4xl">Your loved ones will thank you.</h2>
          <p className="mt-3 text-[16px] text-muted">It takes about ten minutes to get started.</p>
          <ButtonLink prefetch={false} href="/signup" size="lg" className="mt-8 w-full sm:w-auto">
            Get started free <ArrowRight className="size-5" aria-hidden />
          </ButtonLink>
        </div>
      </section>

      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}

function HeroCard() {
  const rows = [
    { name: "Opay wallet", hint: "Linked to 0803… · ends 21", cat: "Fintech wallet" },
    { name: "Land, Ibeju-Lekki", hint: "Survey plan with Uncle Obi", cat: "Land" },
    { name: "GTBank savings", hint: "Ikeja branch · ends 4821", cat: "Bank account" },
  ];
  return (
    <div aria-hidden className="animate-fade-up relative mx-auto w-full max-w-md">
      <div className="rounded-3xl border border-border bg-surface p-5 shadow-card">
        <div className="flex items-center justify-between">
          <p className="font-display text-lg font-semibold">My assets</p>
          <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">Private</span>
        </div>
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.name} className="rounded-2xl border border-border bg-bg p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{r.cat}</p>
              <p className="mt-1 font-semibold">{r.name}</p>
              <p className="text-sm text-muted">{r.hint}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-6 -left-4 flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 pr-5 shadow-card sm:-left-8">
        <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-fg">
          <ShieldCheck className="size-5" />
        </span>
        <div>
          <p className="text-sm font-semibold">Checked in today</p>
          <p className="text-xs text-muted">Next check-in in 90 days</p>
        </div>
      </div>
    </div>
  );
}
