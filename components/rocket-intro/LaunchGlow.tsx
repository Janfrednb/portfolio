"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TIMELINE, env, ignitionSRB, ignitionSSME, range, rocketY, scroll } from "./progress";

/** Gradiente radial cálido dibujado en un canvas (sin assets externos). */
function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,244,214,1)");
  g.addColorStop(0.18, "rgba(255,190,110,0.85)");
  g.addColorStop(0.45, "rgba(255,120,50,0.35)");
  g.addColorStop(1, "rgba(255,80,20,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Resplandor de lanzamiento:
 *  - `pad`: halo enorme detrás de la base, fijo en la plataforma. Crece con la
 *    ignición y se apaga cuando el cohete ya se fue.
 *  - `engine`: halo más pequeño pegado a la base del cohete (sube con él).
 * Sprites = siempre miran a cámara. Aditivos y sin tone mapping → el Bloom los realza.
 */
export default function LaunchGlow() {
  const texture = useMemo(() => makeGlowTexture(), []);
  const pad = useRef<THREE.Sprite>(null);
  const engine = useRef<THREE.Sprite>(null);

  useFrame(({ clock }) => {
    const p = scroll.current;
    const t = clock.elapsedTime;
    const ign = Math.max(ignitionSRB(p), ignitionSSME(p) * 0.45);
    const climb = range(p, TIMELINE.liftoff);
    const flicker = env.reducedMotion ? 1 : 0.92 + Math.sin(t * 17) * 0.05 + Math.sin(t * 29.7) * 0.03;

    if (pad.current) {
      const leave = 1 - range(p, [TIMELINE.liftoff[0] + 0.02, TIMELINE.liftoff[0] + 0.12]);
      const s = 1.2 + ign * 3.4;
      pad.current.scale.set(s * 1.4, s, 1);
      pad.current.material.opacity = ign * leave * 0.6 * flicker;
      pad.current.visible = pad.current.material.opacity > 0.001;
    }
    if (engine.current) {
      engine.current.position.y = rocketY(p) - 0.25;
      const s = (0.8 + ign * 1.8) * (1 + climb * 0.4);
      engine.current.scale.set(s, s, 1);
      engine.current.material.opacity = ign * flicker;
      engine.current.visible = engine.current.material.opacity > 0.001;
    }
  });

  return (
    <>
      {/* Un poco detrás del cohete (z < 0) para que se vea como contraluz */}
      <sprite ref={pad} position={[0, 0.3, -0.6]} visible={false}>
        <spriteMaterial map={texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={0} />
      </sprite>
      <sprite ref={engine} position={[0, -0.25, 0.35]} visible={false}>
        <spriteMaterial map={texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={0} />
      </sprite>
    </>
  );
}
