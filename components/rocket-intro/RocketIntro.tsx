"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useLanguage } from "../i18n";
import { smoothScroll } from "../SmoothScroll";
import Overlay from "./Overlay";
import Preloader from "./Preloader";
import { CONFIG, TIMELINE, clamp01, env, range, scroll } from "./progress";

// Todo lo 3D (three, R3F, drei, el modelo) se carga solo en el cliente y en un chunk aparte.
const SceneCanvas = dynamic(() => import("./Scene"), { ssr: false });

/**
 * Intro 3D: lo primero de la página.
 * Sección de ~800vh con un contenedor sticky de 100vh; el recorrido se
 * convierte en un progreso 0 → 1 que mueve toda la animación.
 */
export default function RocketIntro() {
  const { t, lang } = useLanguage();
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const canvasWrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true); // arranca visible: está arriba del todo

  // ── Progreso del scroll → objeto mutable (sin estado de React) ──
  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;

    env.isMobile = window.matchMedia(`(max-width: ${CONFIG.mobileBreakpoint - 1}px)`).matches;
    env.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const measure = () => {
      const rect = section.getBoundingClientRect();
      const travel = rect.height - sticky.clientHeight;
      scroll.target = travel > 0 ? clamp01(-rect.top / travel) : 0;
    };
    measure();
    scroll.current = scroll.target;

    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

  // ── Solo renderizamos mientras la sección se ve ──
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      // Fuera de pantalla useFrame no corre y `current` se congela:
      // al volver lo igualamos al scroll real para no "rebobinar" todo.
      if (entry.isIntersecting) scroll.current = scroll.target;
      setVisible(entry.isIntersecting);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // ── Relevo 3D → página real ──
  // La sección se superpone a la primera pantalla del contenido (margin-bottom
  // −100svh): al final del zoom el Hero real está JUSTO debajo, en la misma
  // posición que su copia en la pantalla 3D. Desvanecemos el lienzo y queda
  // la página real, ya dentro del marco del MacBook.
  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = scroll.current;
      const el = canvasWrap.current;
      if (el) el.style.opacity = String(1 - range(p, TIMELINE.reveal));
      // Terminada la intro, la capa (que se superpone al Hero) se oculta del
      // todo para no bloquear clics sobre la página.
      if (stickyRef.current) stickyRef.current.style.visibility = p >= 0.999 ? "hidden" : "visible";
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  // ── Saltar intro: directo al Hero, sin reproducir la animación ──
  const skip = useCallback(() => {
    const hero = document.getElementById("top");
    if (!hero) return;
    if (smoothScroll.lenis) smoothScroll.lenis.scrollTo(hero, { immediate: true });
    else hero.scrollIntoView({ behavior: "instant" });
  }, []);

  return (
    <>
      <Preloader />
      <section
        ref={sectionRef}
        id="intro"
        aria-label={`${t.intro.phrase}. Janfred Naranjo`}
        className="pointer-events-none relative z-10"
        style={{ height: `${CONFIG.sectionHeightVh}vh`, marginBottom: "-100svh" }}
      >
        <div ref={stickyRef} className="sticky top-0 isolate h-svh w-full overflow-hidden">
          <div ref={canvasWrap} className="absolute inset-0" aria-hidden>
            <SceneCanvas active={visible} t={t} lang={lang} />
          </div>
          <Overlay active={visible} onSkip={skip} />
        </div>
      </section>
    </>
  );
}
