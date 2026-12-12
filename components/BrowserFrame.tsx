"use client";

import Image from "next/image";
import { useEffect, useState, type MouseEvent } from "react";
import ArrowButton from "./ArrowButton";

const AUTOPLAY_MS = 4500;

/**
 * Marco de navegador para capturas de proyectos.
 * Con una sola imagen la muestra fija; con varias se convierte en un carrusel
 * (flechas, puntos y avance automático que se pausa al pasar el mouse).
 */
export default function BrowserFrame({
  src,
  alt,
  accent,
  aspect = "aspect-[16/10]",
}: {
  src: string | string[];
  alt: string;
  accent?: "fuchsia" | "violet" | "orange";
  aspect?: string;
}) {
  const images = Array.isArray(src) ? src : [src];
  const isCarousel = images.length > 1;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!isCarousel || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % images.length);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [isCarousel, paused, images.length]);

  // Los controles viven dentro de un <a>: evitamos que el clic abra el enlace.
  const go = (e: MouseEvent, next: number) => {
    e.preventDefault();
    e.stopPropagation();
    setIndex((next + images.length) % images.length);
  };

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm transition-transform duration-300 group-hover:-translate-y-1 group-hover:shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="flex items-center gap-1.5 border-b border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
      </div>
      <div
        className={`relative w-full ${aspect}`}
        {...(isCarousel && { role: "region", "aria-roledescription": "carousel", "aria-label": alt })}
      >
        {images.map((img, i) => (
          <Image
            key={img}
            src={img}
            alt={isCarousel ? `${alt} (${i + 1}/${images.length})` : alt}
            fill
            sizes="(min-width: 1152px) 1104px, 100vw"
            className={`object-cover object-top transition-opacity duration-700 ${
              i === index ? "opacity-100" : "opacity-0"
            }`}
            aria-hidden={i !== index}
          />
        ))}

        {isCarousel && (
          <>
            <button
              type="button"
              onClick={(e) => go(e, index - 1)}
              aria-label="Imagen anterior"
              className="absolute top-1/2 left-3 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-zinc-950/60 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 hover:bg-zinc-950/80 focus-visible:opacity-100"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden>
                <path d="M12.7 15.3a1 1 0 0 1-1.4 0l-4.6-4.6a1 1 0 0 1 0-1.4l4.6-4.6a1 1 0 1 1 1.4 1.4L8.8 10l3.9 3.9a1 1 0 0 1 0 1.4Z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={(e) => go(e, index + 1)}
              aria-label="Imagen siguiente"
              className="absolute top-1/2 right-3 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-zinc-950/60 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 hover:bg-zinc-950/80 focus-visible:opacity-100"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden>
                <path d="M7.3 4.7a1 1 0 0 1 1.4 0l4.6 4.6a1 1 0 0 1 0 1.4l-4.6 4.6a1 1 0 1 1-1.4-1.4l3.9-3.9-3.9-3.9a1 1 0 0 1 0-1.4Z" />
              </svg>
            </button>
            <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5 rounded-full bg-zinc-950/50 px-2.5 py-1.5 backdrop-blur">
              {images.map((img, i) => (
                <button
                  key={img}
                  type="button"
                  onClick={(e) => go(e, i)}
                  aria-label={`Ver imagen ${i + 1}`}
                  aria-current={i === index}
                  className={`h-1.5 rounded-full transition-all ${
                    i === index ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
      {accent && <ArrowButton color={accent} />}
    </div>
  );
}
