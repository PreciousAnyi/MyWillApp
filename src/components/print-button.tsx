"use client";

import { Printer } from "@/components/ui/icons";
import { Button } from "./ui/button";

export function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return (
    <Button variant="secondary" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-5" aria-hidden /> {label}
    </Button>
  );
}
