"use client";

import { RouteError } from "@/components/route-error";

export default function ErrorBoundary({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="px-4 py-16">
      <RouteError reset={reset} home="/admin" />
    </div>
  );
}
