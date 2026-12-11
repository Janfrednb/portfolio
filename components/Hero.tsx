"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ReactLogo, NextLogo, FirebaseLogo, TypeScriptLogo, TailwindLogo } from "./Logos";
import { useLanguage } from "./i18n";
import Magnetic from "./Magnetic";

const ParticleText = dynamic(() => import("./ParticleText"), { ssr: false });

const techIcons = [ReactLogo, NextLogo, FirebaseLogo, TypeScriptLogo, TailwindLogo];

/** Evento que lanza la intro 3D cuando el marco del MacBook se arma y el Hero aparece. */
export const INTRO_REVEAL_EVENT = "intro:reveal";

/**
 * @param preview copia visual para la pantalla del portátil 3D: sin id (no
 * duplica el ancla #top) y sin el efecto de partículas.
 */
export default function Hero({ preview = false }: { preview?: boolean }) {
  const { t } = useLanguage();
  const [highlightRevealed, setHighlightRevealed] = useState(true);
  // Las partículas de "ideas" se disparan cuando el Hero se ve de verdad
  // (al terminar la intro), no al cargar la página.
  const [showParticles, setShowParticles] = useState(false);
  useEffect(() => {
    if (preview) return;
    const play = () => setShowParticles(true);
    window.addEventListener(INTRO_REVEAL_EVENT, play);
    return () => window.removeEventListener(INTRO_REVEAL_EVENT, play);
  }, [preview]);

  return (
    <section id={preview ? undefined : "top"} className="bg-dot-grid relative isolate overflow-hidden px-6 py-20 sm:py-28">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="animate-blob absolute -top-20 left-1/4 h-72 w-72 rounded-full bg-fuchsia-400/30 blur-3xl dark:bg-fuchsia-500/25" />
        <div className="animate-blob animation-delay-2000 absolute top-1/3 right-1/4 h-72 w-72 rounded-full bg-violet-400/30 blur-3xl dark:bg-violet-500/25" />
      </div>

      <div className="mx-auto flex max-w-6xl flex-col-reverse items-center gap-12 sm:flex-row">
        <div className="flex-1 text-center sm:text-left">
          <p className="font-mono text-sm text-zinc-500 dark:text-zinc-400">
            <span className="text-fuchsia-500">{"<span>"}</span>
            {t.hero.greeting}
            <span className="text-fuchsia-500">{"</span>"}</span>
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-zinc-950 sm:text-6xl dark:text-zinc-50">
            {t.hero.headingPre}
            <span className="text-fuchsia-500">{"{"}</span>
            <span className="relative inline-block">
              <span
                className={`bg-gradient-to-r from-violet-600 via-fuchsia-500 to-orange-500 bg-clip-text text-transparent transition-opacity duration-500 ${
                  highlightRevealed ? "opacity-100" : "opacity-0"
                }`}
              >
                {t.hero.headingHighlight}
              </span>
              {showParticles && (
                <ParticleText
                  text={t.hero.headingHighlight}
                  onStart={() => setHighlightRevealed(false)}
                  onSettled={() => {
                    setHighlightRevealed(true);
                    setTimeout(() => setShowParticles(false), 500);
                  }}
                />
              )}
            </span>
            <span className="text-fuchsia-500">{"}"}</span>
            {t.hero.headingPost}
          </h1>
          <p className="mt-5 font-mono leading-8 text-zinc-600 dark:text-zinc-400">
            <span className="text-fuchsia-500">{"<p>"}</span> {t.hero.paragraphPre}
            <span className="font-semibold text-zinc-950 dark:text-zinc-50">GymVibe</span>
            {t.hero.paragraphPost}
            <span className="text-fuchsia-500">{"</p>"}</span>
          </p>

          <div className="mt-6 flex items-center justify-center gap-3 sm:justify-start">
            {techIcons.map((Icon, i) => (
              <div
                key={i}
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-white/5"
              >
                <Icon />
              </div>
            ))}
            <span className="font-mono text-sm text-zinc-400 dark:text-zinc-500">
              {t.hero.more}
            </span>
          </div>

          <div className="mt-8 flex flex-col justify-center gap-4 sm:flex-row sm:justify-start">
            <Magnetic>
              <a
                href="#gymvibe"
                className="rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-orange-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-fuchsia-500/25"
              >
                {t.hero.ctaPrimary}
              </a>
            </Magnetic>
            <Magnetic>
              <a
                href="#contacto"
                className="rounded-full border border-zinc-300 px-6 py-3 text-sm font-medium text-zinc-950 dark:border-zinc-700 dark:text-zinc-50"
              >
                {t.hero.ctaSecondary}
              </a>
            </Magnetic>
          </div>
        </div>

        <div className="relative h-80 w-64 shrink-0 sm:h-[28rem] sm:w-80">
          <div className="absolute inset-0 bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-500 [clip-path:polygon(50%_0%,100%_25%,100%_75%,50%_100%,0%_75%,0%_25%)]" />
          <div className="absolute inset-1.5 overflow-hidden [clip-path:polygon(50%_0%,100%_25%,100%_75%,50%_100%,0%_75%,0%_25%)]">
            <Image src="/profile.jpg" alt="Janfred Naranjo" fill className="object-cover" />
          </div>
          <span className="absolute bottom-2 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-500 font-mono text-white shadow-lg">
            {"</>"}
          </span>
        </div>
      </div>
    </section>
  );
}
