"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { StaticLanguageProvider, type Lang } from "../i18n";
import Hero from "../Hero";
import TrustedBy from "../TrustedBy";
import FeaturedProject from "../FeaturedProject";
import Stack from "../Stack";
import Contact from "../Contact";
import type { screenPixels } from "./cameraMath";
import { OUTRO, TIMELINE, ease, outroScroll, range, scroll } from "./progress";

type ScreenPx = ReturnType<typeof screenPixels>;

/**
 * Lo que se ve en la pantalla del portátil 3D: TU PÁGINA REAL (los mismos
 * componentes), pintada a escala 1:1 con el viewport. En la pose final de la
 * cámara cada píxel de aquí cae exactamente donde estará ese mismo píxel en
 * la página → el relevo 3D ↔ página real no se nota.
 *
 * drei <Html> monta esto en OTRA raíz de React: no hay contexto de idioma
 * (lo damos con StaticLanguageProvider) ni useFrame (usamos un rAF propio
 * que lee el mismo progreso que la escena 3D).
 */
function ScreenPage({
  px,
  lang,
  power,
  align,
  children,
}: {
  px: ScreenPx;
  lang: Lang;
  /** 0 = pantalla apagada, 1 = encendida. Se llama cada frame. */
  power: () => number;
  /** "start" = la página desde arriba (intro); "end" = el final de la página. */
  align: "start" | "end";
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);

  // Copias SIN id: si no, getElementById("contacto") encontraría esta copia
  // (está antes en el DOM) y romperíamos los enlaces del menú.
  useLayoutEffect(() => {
    root.current?.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  });

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = root.current;
      if (!el) return;
      const on = power();
      el.style.opacity = String(on);
      el.style.visibility = on > 0 ? "visible" : "hidden";
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [power]);

  const { region } = px;
  return (
    <StaticLanguageProvider lang={lang}>
      <div
        ref={root}
        className="screen-preview relative overflow-hidden bg-background text-foreground"
        style={{ width: px.width, height: px.height, opacity: 0, visibility: "hidden" }}
      >
        <div
          className="absolute flex flex-col overflow-hidden"
          style={{
            left: region.left,
            top: region.top,
            width: region.width,
            height: region.height,
            justifyContent: align === "end" ? "flex-end" : "flex-start",
          }}
        >
          {/* shrink-0: el flex no debe comprimir las secciones (miden lo mismo que en la página) */}
          <div className="shrink-0">{children}</div>
        </div>
      </div>
    </StaticLanguageProvider>
  );
}

/* La pantalla se enciende en el último 40% de la apertura de la tapa. */
const introPower = () => range(ease.inOutCubic(range(scroll.current, TIMELINE.lid)), [0.6, 1]);
const outroPower = () => range(1 - ease.inOutCubic(range(outroScroll.current, OUTRO.close)), [0.6, 1]);

/** Intro: el principio de tu portafolio, tal como lo verás al terminar el zoom. */
export function IntroScreen({ px, lang }: { px: ScreenPx; lang: Lang }) {
  return (
    <ScreenPage px={px} lang={lang} power={introPower} align="start">
      <Hero preview />
      <TrustedBy />
      <FeaturedProject />
    </ScreenPage>
  );
}

/** Final: el final de tu portafolio (Stack + Contacto), lo último que viste. */
export function OutroScreen({ px, lang }: { px: ScreenPx; lang: Lang }) {
  return (
    <ScreenPage px={px} lang={lang} power={outroPower} align="end">
      <Stack />
      <Contact />
    </ScreenPage>
  );
}
