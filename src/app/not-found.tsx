import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <Wordmark />
      <h1 className="mt-10 text-3xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-sm text-[15px] text-muted">The link may be old, or the page may have moved.</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-fg">
        Go to the home page
      </Link>
    </main>
  );
}
