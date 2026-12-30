"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DoorOpen, Eye, EyeSlash } from "@/components/ui/icons";

const Amounts = createContext<{ shown: boolean; toggle: () => void }>({ shown: false, toggle: () => undefined });

/** Amounts start hidden on every visit and are never remembered as shown. */
export function AmountsProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return <Amounts.Provider value={{ shown, toggle: () => setShown((s) => !s) }}>{children}</Amounts.Provider>;
}

export function Amount({ children }: { children: string }) {
  const { shown } = useContext(Amounts);
  if (shown) return <>{children}</>;
  return (
    <>
      <span aria-hidden>₦••••</span>
      <span className="sr-only">Amount hidden</span>
    </>
  );
}

const iconButton = "grid size-11 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-text";

export function AmountsToggle() {
  const { shown, toggle } = useContext(Amounts);
  return (
    <button type="button" onClick={toggle} aria-pressed={shown} className={iconButton} aria-label="Show amounts" title={shown ? "Hide amounts" : "Show amounts"}>
      {shown ? <EyeSlash className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
    </button>
  );
}

/** Blanks the page at once, signs out, and lands somewhere ordinary with this page gone from the Back button. */
export function QuickExit() {
  return (
    <button
      type="button"
      className={iconButton}
      aria-label="Leave quickly and sign out"
      title="Leave quickly"
      onClick={async () => {
        document.documentElement.style.visibility = "hidden";
        const done = fetch("/auth/signout", { method: "POST", keepalive: true, redirect: "manual" }).catch(() => undefined);
        await Promise.race([done, new Promise((r) => setTimeout(r, 1200))]);
        window.location.replace("https://www.google.com/");
      }}
    >
      <DoorOpen className="size-5" aria-hidden />
    </button>
  );
}
