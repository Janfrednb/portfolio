"use client";

import { useEffect, useRef } from "react";
import { useLanguage } from "../i18n";
import { range, scroll } from "./progress";

/**
 * Capa DOM sobre el canvas. Sin estado de React por frame:
 * un loop rAF lee `scroll.current` y escribe estilos en los nodos.
 */
export default function Overlay({ active, onSkip }: { active: boolean; onSkip: () => void }) {
  const { t } = useLanguage();
  const hint = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = -1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = scroll.current;
      if (p === last) return;
      last = p;
      if (hint.current) {
        const o = 1 - range(p, [0, 0.04]);
        hint.current.style.opacity = String(o);
        hint.current.style.visibility = o > 0 ? "visible" : "hidden";
      }
      if (skip.current) {
        // El botón de saltar desaparece cuando la intro ya casi terminó.
        const o = 1 - range(p, [0.9, 0.97]);
        skip.current.style.opacity = String(o);
        skip.current.style.visibility = o > 0 ? "visible" : "hidden";
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {/* Indicador de scroll */}
      <div ref={hint} className="absolute inset-x-0 bottom-10 flex flex-col items-center gap-3 text-center">
        <p className="font-mono text-xs tracking-[0.3em] text-zinc-500 uppercase dark:text-zinc-400">
          {t.intro.scroll}
        </p>
        <span className="relative flex h-9 w-5 justify-center rounded-full border border-zinc-400/60 dark:border-zinc-500/60">
          <span className="mt-1.5 h-2 w-0.5 animate-bounce rounded-full bg-brand" />
        </span>
      </div>

      {/* Saltar intro */}
      <button
        ref={skip}
        type="button"
        onClick={onSkip}
        className="pointer-events-auto absolute right-6 bottom-8 rounded-full border border-zinc-300/70 bg-white/60 px-4 py-1.5 font-mono text-xs text-zinc-600 backdrop-blur transition-colors hover:border-brand hover:text-zinc-950 sm:right-16 dark:border-zinc-700/70 dark:bg-black/40 dark:text-zinc-400 dark:hover:text-zinc-50"
      >
        {t.intro.skip} ↓
      </button>

      {/* Crédito del modelo (requisito de las pautas de NASA) */}
      <p className="absolute bottom-3 left-6 font-mono text-[10px] text-zinc-500/70">{t.intro.credit}</p>
    </div>
  );
}
