"use client";

import { useEffect, type ReactNode } from "react";
import Lenis from "lenis";

/** Instancia activa de Lenis, para saltar de sección sin pelear con el smooth scroll. */
export const smoothScroll: { lenis: Lenis | null } = { lenis: null };

export default function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.1,
      smoothWheel: true,
    });
    smoothScroll.lenis = lenis;

    function raf(time: number) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    return () => {
      smoothScroll.lenis = null;
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
