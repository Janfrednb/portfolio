"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useLanguage } from "../i18n";
import { smoothScroll } from "../SmoothScroll";
import { OUTRO, clamp01, outroScroll, range } from "./progress";

const OutroCanvas = dynamic(() => import("./OutroScene"), { ssr: false });

/**
 * Final de la página (después de Contacto): el marco del MacBook vuelve a ser
 * el portátil 3D, la cámara se aleja y la tapa se cierra.
 * Misma técnica que la intro: sección alta + contenedor sticky de 100vh.
 */
export default function LaptopOutro() {
  const { t, lang } = useLanguage();
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const canvasWrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(false); // montar el lienzo solo al acercarse
  const [visible, setVisible] = useState(false); // renderizar solo si se ve

  // Progreso del scroll → objeto mutable.
  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;
    const measure = () => {
      const rect = section.getBoundingClientRect();
      const travel = rect.height - sticky.clientHeight;
      outroScroll.target = travel > 0 ? clamp01(-rect.top / travel) : 0;
    };
    measure();
    outroScroll.current = outroScroll.target;
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const nearObs = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "100% 0px" });
    const visObs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) outroScroll.current = outroScroll.target;
      setVisible(e.isIntersecting);
    });
    nearObs.observe(section);
    visObs.observe(section);
    return () => {
      nearObs.disconnect();
      visObs.disconnect();
    };
  }, []);

  // Entrada suave (el lienzo aparece mientras la sección sube) + botón final.
  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const q = outroScroll.current;
      // Mientras la sección todavía sube (q = 0) se superpone al contenido: oculta.
      // En cuanto se fija arriba, el portátil 3D aparece justo donde estaba el
      // marco del MacBook, con la misma página en pantalla.
      if (stickyRef.current) stickyRef.current.style.visibility = outroScroll.target > 0 ? "visible" : "hidden";
      if (canvasWrap.current) canvasWrap.current.style.opacity = String(range(q, [0, 0.025]));
      const b = range(outroScroll.current, OUTRO.button);
      if (button.current) {
        button.current.style.opacity = String(b);
        button.current.style.pointerEvents = b > 0.5 ? "auto" : "none";
        button.current.tabIndex = b > 0.5 ? 0 : -1;
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  // Volver arriba de golpe: la intro arranca otra vez en la plataforma.
  const backToTop = useCallback(() => {
    if (smoothScroll.lenis) smoothScroll.lenis.scrollTo(0, { immediate: true });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label={t.contact.title}
      className="pointer-events-none relative z-10"
      // Se superpone a la última pantalla del contenido (Contacto): así el relevo
      // página → 3D ocurre sin mover nada.
      style={{ height: `${OUTRO.sectionHeightVh}vh`, marginTop: "-100svh" }}
    >
      <div ref={stickyRef} className="sticky top-0 isolate h-svh w-full overflow-hidden" style={{ visibility: "hidden" }}>
        <div ref={canvasWrap} className="absolute inset-0" style={{ opacity: 0 }} aria-hidden>
          {near && <OutroCanvas active={visible} lang={lang} />}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-[6%] z-20 flex justify-center">
          <button
            ref={button}
            type="button"
            onClick={backToTop}
            tabIndex={-1}
            className="rounded-full border border-zinc-300/70 bg-white/60 px-5 py-2 font-mono text-sm text-zinc-700 opacity-0 backdrop-blur transition-colors hover:border-brand hover:text-zinc-950 dark:border-zinc-700/70 dark:bg-black/40 dark:text-zinc-300 dark:hover:text-zinc-50"
          >
            ↑ {t.intro.backToTop}
          </button>
        </div>
      </div>
    </section>
  );
}
