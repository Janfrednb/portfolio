"use client";

import { Environment, Lightformer } from "@react-three/drei";

/**
 * Luces comunes de la intro y del final:
 * - Environment con Lightformers: un "HDR" generado en local (cubemap), sin
 *   descargar nada. Solo afecta reflejos/iluminación, NO el fondo.
 * - Luz principal fría (luna/espacio) + contraluz suave.
 */
export default function SceneLights() {
  return (
    <>
      <Environment resolution={256} frames={1} environmentIntensity={0.55}>
        {/* Cielo frío arriba */}
        <Lightformer form="rect" intensity={1.6} color="#c7d6ff" position={[0, 6, -2]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
        {/* Luna: panel lateral frío */}
        <Lightformer form="rect" intensity={3} color="#dfe8ff" position={[-6, 3, 3]} rotation-y={Math.PI / 3} scale={[4, 6, 1]} />
        {/* Rebote neutro desde abajo (el calor del despegue lo pone la luz de los motores;
            uno cálido aquí teñía de cobre los cantos del portátil) */}
        <Lightformer form="rect" intensity={0.6} color="#9aa0ad" position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} />
        {/* Toque de marca en el contraluz */}
        <Lightformer form="ring" intensity={1.2} color="#d946ef" position={[5, 2, -5]} scale={3} />
      </Environment>

      <hemisphereLight args={["#aab8ff", "#1a1020", 0.35]} />
      {/* Luz principal: fría, como la luna */}
      <directionalLight position={[-5, 7, 6]} intensity={2.4} color="#dbe6ff" />
      {/* Contra luz suave para separar la silueta del fondo */}
      <directionalLight position={[4, 3, -6]} intensity={0.9} color="#b9a4ff" />
    </>
  );
}
