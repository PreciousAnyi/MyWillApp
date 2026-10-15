import Link from "next/link";
import { brand } from "@/config/brand";
import { LegalDisclaimer } from "../brand/disclaimers";
import { Wordmark } from "../brand/logo";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Wordmark />
          <p className="max-w-md text-[15px] leading-relaxed text-muted">{brand.tagline}</p>
          <LegalDisclaimer variant="inline" className="max-w-md" />
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-2 text-[15px]">
          <Link prefetch={false} href="/#how-it-works" className="py-2 text-muted hover:text-text">How it works</Link>
          <Link prefetch={false} href="/#pricing" className="py-2 text-muted hover:text-text">Pricing</Link>
          <Link prefetch={false} href="/#faq" className="py-2 text-muted hover:text-text">Questions</Link>
          <Link prefetch={false} href="/login" className="py-2 text-muted hover:text-text">Log in</Link>
          <Link prefetch={false} href="/signup" className="py-2 text-muted hover:text-text">Create account</Link>
          <a href={`mailto:${brand.supportEmail}`} className="py-2 text-muted hover:text-text">Contact us</a>
          <Link prefetch={false} href="/privacy" className="py-2 text-muted hover:text-text">Privacy Policy</Link>
          <Link prefetch={false} href="/terms" className="py-2 text-muted hover:text-text">Terms of Service</Link>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-5 text-[13px] text-muted sm:px-6">
          © {new Date().getFullYear()} {brand.name}. Made with care in Nigeria.
        </p>
      </div>
    </footer>
  );
}
