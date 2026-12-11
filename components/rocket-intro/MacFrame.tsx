"use client";

import { useEffect, useRef } from "react";
import { INTRO_REVEAL_EVENT } from "../Hero";
import { CONFIG, FRAME, OUTRO, TIMELINE, damp, frameBezel, outroScroll, range, scroll } from "./progress";

/**
 * MARCO DEL MACBOOK alrededor del viewport.
 *
 * Al terminar el zoom de la intro, la pantalla 3D ocupa justo el interior de
 * este marco; entonces el marco se "arma" (el bisel crece desde los bordes y
 * la muesca baja) y la página real aparece dentro. A partir de ahí todo tu
 * portafolio se recorre DENTRO de la pantalla del MacBook. Al final, el
 * portátil 3D toma el relevo en la misma posición y el marco se desarma.
 *
 * También coordina, en un solo rAF, las variables CSS globales:
 *   --frame-inset     grosor actual del bisel (la barra de navegación lo usa)
 *   --frame-radius    radio de las esquinas de la pantalla
 *   --content-opacity opacidad del contenido real de la página
 */
export default function MacFrame() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    let raf = 0;
    let last = performance.now();
    // Copias suavizadas del progreso (mismo damping que la escena 3D, pero
    // sin depender de que el lienzo esté renderizando).
    let p = scroll.target;
    let q = outroScroll.target;
    let revealed = false;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      p = damp(p, scroll.target, CONFIG.smoothing, dt);
      q = damp(q, outroScroll.target, CONFIG.smoothing, dt);

      // Marco: se arma al final del zoom y se desarma cuando el 3D del final lo releva.
      const f = Math.min(range(p, TIMELINE.frame), 1 - range(q, [OUTRO.hold[0], OUTRO.hold[0] + 0.03]));
      // Contenido real: aparece con el relevo de la intro, se oculta con el del final.
      const content = range(p, TIMELINE.reveal) * (1 - range(q, [0.02, 0.05]));

      const mobile = window.innerWidth < 768;
      const bezel = frameBezel(window.innerWidth);
      html.style.setProperty("--frame-inset", `${(bezel * f).toFixed(2)}px`);
      html.style.setProperty("--frame-radius", `${((mobile ? FRAME.radiusMobile : FRAME.radius) * f).toFixed(2)}px`);
      html.style.setProperty("--content-opacity", content.toFixed(3));
      // Mientras la página está oculta (intro / final) no debe recibir clics.
      html.style.setProperty("--content-events", content > 0.5 ? "auto" : "none");
      const el = root.current;
      if (el) {
        el.style.setProperty("--f", f.toFixed(3));
        el.style.visibility = f > 0.001 ? "visible" : "hidden";
      }

      // Las partículas de "ideas" del Hero se lanzan justo cuando aparece.
      if (!revealed && content > 0.5) {
        revealed = true;
        window.dispatchEvent(new Event(INTRO_REVEAL_EVENT));
      } else if (revealed && content < 0.05) {
        revealed = false; // al volver a la intro, se podrán repetir
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={root} aria-hidden className="mac-frame" style={{ visibility: "hidden" }}>
      {/* Interior de la pantalla: su sombra gigante pinta el bisel negro alrededor */}
      <div className="mac-frame__screen" />
      {/* Canto de aluminio en el borde del viewport */}
      <div className="mac-frame__rim" />
      {/* Muesca con la cámara */}
      <div className="mac-frame__notch">
        <span className="mac-frame__camera" />
      </div>
    </div>
  );
}
