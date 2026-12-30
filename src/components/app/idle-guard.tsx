"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IDLE_MS, WARN_MS } from "@/lib/session-policy";

const PING_MS = 4 * 60 * 1000;

let leaving = false;

function signOut() {
  if (leaving) return; // a second request would cancel the first on a slow connection
  leaving = true;
  document.documentElement.style.visibility = "hidden";
  const form = document.createElement("form");
  form.method = "post";
  form.action = "/auth/signout?idle=1";
  document.body.append(form);
  form.submit();
}

/** Signs out a page nobody is using, so a phone picked up by someone else shows nothing. */
export function IdleGuard() {
  const last = useRef(0);
  const [warning, setWarning] = useState(false);
  const warned = useRef(false);

  useEffect(() => {
    last.current = Date.now();
    let pinged = Date.now();
    const check = () => {
      const idle = Date.now() - last.current;
      if (idle >= IDLE_MS) return signOut();
      const warn = idle >= IDLE_MS - WARN_MS;
      if (warn !== warned.current) {
        warned.current = warn;
        setWarning(warn);
      }
    };
    const active = () => {
      if (warned.current) return; // the dialog's button decides
      const now = Date.now();
      if (now - last.current >= IDLE_MS) return signOut();
      last.current = now;
      if (now - pinged > PING_MS) {
        pinged = now;
        void fetch("/app/alive", { cache: "no-store" }).catch(() => undefined);
      }
    };
    // A page brought back with the Back button after signing out must not show what was there.
    const shown = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    const timer = window.setInterval(check, 5000);
    const events = ["pointerdown", "keydown", "scroll", "input"] as const;
    events.forEach((n) => window.addEventListener(n, active, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", shown);
    return () => {
      window.clearInterval(timer);
      events.forEach((n) => window.removeEventListener(n, active, { capture: true }));
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", shown);
    };
  }, []);

  const stay = () => {
    last.current = Date.now();
    warned.current = false;
    setWarning(false);
    void fetch("/app/alive", { cache: "no-store" }).catch(() => undefined);
  };

  return (
    <Dialog
      open={warning}
      onClose={stay}
      title="Still there?"
      description="We'll sign you out in a minute to keep your list private. Anything you haven't saved will be lost."
      footer={<Button onClick={stay}>Stay signed in</Button>}
    />
  );
}
