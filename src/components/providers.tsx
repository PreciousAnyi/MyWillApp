"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { ToastProvider } from "./ui/toast";

export function Providers({ children, nonce }: { children: ReactNode; nonce?: string }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" storageKey="mywillapp-theme" enableSystem disableTransitionOnChange nonce={nonce}>
      <ToastProvider>{children}</ToastProvider>
    </ThemeProvider>
  );
}
