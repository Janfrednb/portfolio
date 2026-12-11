"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Lang } from "../i18n";
import Laptop, { type LaptopState } from "./Laptop";
import SceneLights from "./Lighting";
import AdaptiveQuality from "./AdaptiveQuality";
import { OutroScreen } from "./ScreenPreview";
import { laptopPose, screenFillPose, screenPixels } from "./cameraMath";
import { OUTRO, ease, frameBezel, outroScroll, range, stepOutroScroll } from "./progress";

/* Estado del portátil en el final: siempre visible; la tapa se cierra. */
function outroLaptopState(): LaptopState {
  return { opacity: 1, open: 1 - ease.inOutCubic(range(outroScroll.current, OUTRO.close)) };
}

/* Suaviza el progreso del final. Primer hijo → corre antes que los demás. */
function OutroDriver() {
  useFrame((_, dt) => stepOutroScroll(dt));
  return null;
}

/**
 * Cámara del final: el zoom de la intro AL REVÉS.
 *   pantalla = interior del marco del MacBook → se aleja hasta el plano de 3/4
 *   → (la tapa se cierra).
 * La mirada sigue centrada en la pantalla hasta el último tramo.
 */
function OutroCamera({ screenRef }: { screenRef: React.RefObject<THREE.Mesh | null> }) {
  const size = useThree((s) => s.size);
  const v = useMemo(
    () => ({
      fillPos: new THREE.Vector3(),
      fillLook: new THREE.Vector3(),
      bPos: new THREE.Vector3(),
      bLook: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
    }),
    [],
  );

  useFrame(({ camera }) => {
    const screen = screenRef.current;
    if (!screen) return;
    const cam = camera as THREE.PerspectiveCamera;
    const q = outroScroll.current;
    screenFillPose(screen, cam, size, frameBezel(size.width), v.fillPos, v.fillLook);
    laptopPose(cam, v.bPos, v.bLook);

    const d = ease.inOutCubic(range(q, OUTRO.dezoom));
    v.pos.lerpVectors(v.fillPos, v.bPos, d);
    v.look.lerpVectors(v.fillLook, v.bLook, Math.max(0, (d - 0.4) / 0.6));
    camera.position.copy(v.pos);
    camera.lookAt(v.look);
  });
  return null;
}

function OutroContents({ lang }: { lang: Lang }) {
  const screen = useRef<THREE.Mesh>(null);
  const size = useThree((s) => s.size);
  const px = useMemo(() => screenPixels(size.width, size.height, frameBezel(size.width)), [size.width, size.height]);
  return (
    <>
      <OutroDriver />
      {/* La cámara antes que el portátil: su <Html> usa la cámara ya movida. */}
      <OutroCamera screenRef={screen} />
      <SceneLights />
      <Laptop
        ref={screen}
        state={outroLaptopState}
        distanceFactor={px.distanceFactor}
        screenContent={<OutroScreen px={px} lang={lang} />}
      />
    </>
  );
}

/** Lienzo del final. Transparente: se ve el fondo de espacio del sitio. */
export default function OutroCanvas({ active, lang }: { active: boolean; lang: Lang }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 40, near: 0.1, far: 300, position: [0, 44, 8] }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ background: "transparent" }}
    >
      <AdaptiveQuality />
      <OutroContents lang={lang} />
    </Canvas>
  );
}
