import Link from "next/link";
import { Wordmark } from "../brand/logo";
import { ThemeToggle } from "../theme-toggle";
import { ButtonLink } from "../ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-bg/90 backdrop-blur supports-[backdrop-filter]:bg-bg/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link prefetch={false} href="/" className="rounded-lg" aria-label="MyWillApp home">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          <Link prefetch={false} href="/#how-it-works" className="rounded-lg px-3 py-2 text-[15px] font-medium text-muted hover:text-text">
            How it works
          </Link>
          <Link prefetch={false} href="/#pricing" className="rounded-lg px-3 py-2 text-[15px] font-medium text-muted hover:text-text">
            Pricing
          </Link>
          <Link prefetch={false} href="/#faq" className="rounded-lg px-3 py-2 text-[15px] font-medium text-muted hover:text-text">
            Questions
          </Link>
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle compact />
          <Link prefetch={false} href="/login" className="hidden min-h-11 items-center rounded-xl px-3 text-[15px] font-semibold hover:bg-surface-2 sm:inline-flex">
            Log in
          </Link>
          <ButtonLink prefetch={false} href="/signup" size="sm" className="whitespace-nowrap">
            Get started free
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
