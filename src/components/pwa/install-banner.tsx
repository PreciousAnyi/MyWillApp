"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { brand } from "@/config/brand";
import { Logomark } from "../brand/logo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const KEY = "mywillapp:install-dismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** "Add MyWillApp to your home screen" on mobile, when the browser offers installation. */
export function InstallBanner({ position = "bottom" }: { position?: "bottom" | "above-nav" }) {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      const mobile = window.matchMedia("(max-width: 1023px)").matches;
      if (!standalone && mobile && !readDismissed()) setEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!event) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* private mode: just hide it for now */
    }
    setEvent(null);
  };

  return (
    <div
      className={`animate-fade-up fixed inset-x-3 z-40 ${position === "above-nav" ? "bottom-[calc(4.75rem+env(safe-area-inset-bottom))]" : "bottom-[calc(0.75rem+env(safe-area-inset-bottom))]"}`}
      role="region"
      aria-label="Install app"
    >
      <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <Logomark className="size-10 shrink-0" />
        <p className="flex-1 text-[14px] font-semibold leading-snug">Add {brand.name} to your home screen</p>
        <button
          type="button"
          onClick={async () => {
            await event.prompt();
            await event.userChoice.catch(() => undefined);
            dismiss();
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-fg"
        >
          <Download className="size-4" aria-hidden /> Install
        </button>
        <button type="button" onClick={dismiss} className="grid size-11 place-items-center rounded-xl text-muted hover:bg-surface-2" aria-label="Not now">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
