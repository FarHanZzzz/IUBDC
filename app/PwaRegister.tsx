"use client";
import { useEffect } from "react";

declare global {
  interface Window {
    __iubdcInstallPrompt?: BeforeInstallPromptEvent | null;
  }
  interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
  }
}

export default function PwaRegister() {
  useEffect(() => {
    try {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/sw.js", { updateViaCache: "none" })
          .then((reg) => {
            reg.update().catch(() => {});
          })
          .catch(() => {});
      }
    } catch {}

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__iubdcInstallPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new CustomEvent("iubdc:installable"));
    };
    const onInstalled = () => {
      window.__iubdcInstallPrompt = null;
      window.dispatchEvent(new CustomEvent("iubdc:installable"));
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return null;
}
