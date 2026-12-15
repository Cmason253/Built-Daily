"use client";
import { useLayoutEffect, useRef, useState } from "react";

/** Fills the space from this element's top down to the top of `bottomSelector` (e.g. the tab bar). */
export function FitHeight({ bottomSelector, children, className }: { bottomSelector?: string; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      const bottomEl = bottomSelector ? document.querySelector(bottomSelector) : null;
      const bottom = bottomEl ? bottomEl.getBoundingClientRect().height : 0;
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      setH(Math.max(320, viewport - el.getBoundingClientRect().top - bottom));
    };
    window.scrollTo(0, 0);
    fit();
    // The chat scrolls inside itself; stop the page behind it from scrolling (restored on leave).
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("resize", fit);
    };
  }, [bottomSelector]);
  return <div ref={ref} className={className} style={{ height: h ?? "calc(100dvh - 9rem)" }}>{children}</div>;
}
