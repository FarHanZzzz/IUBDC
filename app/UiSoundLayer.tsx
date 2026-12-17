"use client";
import { useEffect } from "react";
import { playContextualClick } from "./sounds";

export default function UiSoundLayer() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      // Defer 1 microtask so React onClick handlers that trigger explicit ASMR sounds
      // (playFollow, playUnfollow, playDismiss, playBookmark, etc.) mark themselves first.
      queueMicrotask(() => playContextualClick(e.target));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
