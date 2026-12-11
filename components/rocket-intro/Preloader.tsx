"use client";

import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";
import { useLanguage } from "../i18n";

/**
 * Preloader con el mismo estilo que el que ya tenía el sitio, pero con el
 * progreso REAL de carga de los assets 3D (useProgress de drei escucha al
 * LoadingManager de three). Se oculta cuando todo cargó.
 */
export default function Preloader() {
  const { t } = useLanguage();
  const { progress, active, total } = useProgress();
  const [timedOut, setTimedOut] = useState(false);
  const [hidden, setHidden] = useState(false);

  // Red de seguridad: si algo falla al cargar, no dejamos la página tapada.
  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), 12000);
    return () => clearTimeout(id);
  }, []);

  const done = timedOut || (total > 0 && !active && progress >= 100);

  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setHidden(true), 700);
    return () => clearTimeout(id);
  }, [done]);

  if (hidden) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white transition-opacity duration-700 dark:bg-black ${
        done ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <span className="font-mono text-sm text-brand">{Math.round(progress)}%</span>
      <p className="mt-3 font-mono text-lg font-semibold text-zinc-950 sm:text-2xl dark:text-zinc-50">
        TRANSFORMO IDEAS EN SOFTWARE
        <span className="text-zinc-400 dark:text-zinc-600"> · JANFRED NARANJO</span>
      </p>
      <p className="mt-2 font-mono text-xs text-zinc-500">{t.intro.loading}</p>
      <div className="mt-6 h-px w-48 overflow-hidden bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-orange-500 transition-[width] duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
