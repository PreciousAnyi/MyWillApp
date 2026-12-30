"use client";

import { ArrowCounterClockwise } from "@/components/ui/icons";
import { Button, ButtonLink } from "./ui/button";

export function RouteError({ reset, home = "/" }: { reset: () => void; home?: string }) {
  return (
    <div role="alert" className="mx-auto max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-card">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Sorry about that. Your information is safe. Please try again, and if it keeps happening, let us know.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button onClick={reset}>
          <ArrowCounterClockwise className="size-4" aria-hidden /> Try again
        </Button>
        <ButtonLink href={home} variant="secondary">
          Go back home
        </ButtonLink>
      </div>
    </div>
  );
}
