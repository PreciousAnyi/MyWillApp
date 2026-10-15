"use client";

import { RouteError } from "@/components/route-error";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError reset={reset} home="/app" />;
}
