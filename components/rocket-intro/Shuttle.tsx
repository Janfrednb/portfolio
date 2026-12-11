"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { CONFIG } from "./progress";

/**
 * El GLB (preparado con scripts/prepare-shuttle.mjs) trae cuatro nodos raíz:
 *   Orbiter, Engines, ExternalTank, SRB
 * Todos en las mismas unidades (~40 por metro) y acostados sobre su eje X.
 * Aquí los ponemos de pie y los colocamos como en la plataforma real.
 */
export const SHUTTLE_SCALE = 1 / 560; // 1 unidad de escena ≈ 14 m → el conjunto mide ~4 unidades

/**
 * Colocación, en unidades del MODELO (≈40 por metro) y con sus ejes originales:
 *   X = eje largo (punta hacia +X) · Y = lateral (plano de las alas) · Z = panza(-)/cola(+)
 * Valores derivados de las medidas reales del Space Shuttle.
 */
const M = 40; // unidades del modelo por metro
export const LAYOUT = {
  // Tanque externo: Ø 8,4 m, centrado en el origen. Base en X = -940.
  tank: [0, 0, 0] as const,
  // SRB: a los lados del tanque (4,2 m + 1,85 m + holgura) y ~4,5 m más bajos en la punta.
  srbOffsetY: 6.35 * M,
  srbX: -130,
  // Orbitador: su fuselaje acaba en X = -527 (el timón sobresale hasta -706).
  // Esa pared trasera queda 3 m sobre la base del tanque, con la panza a 2 m del tanque.
  orbiter: [-940 + 3 * M + 527, 0, 4.2 * M + 2 * M + 140] as const,
  // Motores principales (SSME): el GLB trae UNA tobera (garganta en X=+10, boca en X=-92);
  // la usamos 3 veces en la pared trasera: una arriba al centro y dos abajo.
  engines: [
    [-940 + 3 * M - 10, 0, 4.2 * M + 2 * M + 140 + 55],
    [-940 + 3 * M - 10, 60, 4.2 * M + 2 * M + 140 - 45],
    [-940 + 3 * M - 10, -60, 4.2 * M + 2 * M + 140 - 45],
  ] as const,
  /** Punto más bajo del conjunto (toberas de los SRB) para apoyarlo en la plataforma. */
  lowestX: -890 - 130,
} as const;

/**
 * Convierte un punto del modelo a coordenadas de escena (relativas al grupo del
 * transbordador): misma rotación +90° en Z, misma escala y mismo desplazamiento.
 *   (x, y, z)_modelo → (-y, x - lowestX, z) · escala
 */
function toScene(x: number, y: number, z: number) {
  return new THREE.Vector3(-y, x - LAYOUT.lowestX, z).multiplyScalar(SHUTTLE_SCALE);
}

export type Nozzle = { kind: "srb" | "ssme"; position: THREE.Vector3; radius: number };

/** Bocas de las toberas en coordenadas de escena. Las usan llamas, humo y resplandor. */
export const NOZZLES: Nozzle[] = [
  // SRB: tobera de Ø 3,8 m en el extremo inferior (X = srbX - 890).
  ...[1, -1].map((side) => ({
    kind: "srb" as const,
    position: toScene(LAYOUT.srbX - 890, side * LAYOUT.srbOffsetY, 0),
    radius: 1.9 * M * SHUTTLE_SCALE,
  })),
  // SSME: la boca de cada tobera está 92 unidades por debajo de su origen.
  ...LAYOUT.engines.map(([x, y, z]) => ({
    kind: "ssme" as const,
    position: toScene(x - 92, y, z),
    radius: 1.15 * M * SHUTTLE_SCALE,
  })),
];

type PartProps = { object: THREE.Object3D; children?: ReactNode } & Omit<
  React.ComponentProps<"group">,
  "children"
>;

function Part({ object, ...props }: PartProps) {
  return (
    <group {...props}>
      <primitive object={object} />
    </group>
  );
}

export default function Shuttle(props: React.ComponentProps<"group">) {
  const { scene } = useGLTF(CONFIG.assets.shuttle, false, true);

  // Separamos las piezas. El SRB se usa dos veces: clonamos la segunda.
  // Trabajamos sobre un CLON de la escena cacheada: <primitive> re-parenta los
  // nodos, y si el componente se vuelve a montar (HMR, StrictMode, Suspense)
  // la escena original ya no los tendría. El clon comparte geometrías y
  // materiales, así que es barato.
  const parts = useMemo(() => {
    const model = scene.clone(true);
    const get = (name: string) => {
      const node = model.getObjectByName(name);
      if (!node) throw new Error(`shuttle.glb: falta el nodo ${name}`);
      return node;
    };
    const orbiter = get("Orbiter");
    const tank = get("ExternalTank");
    const srb = get("SRB");
    const engine = get("Engines");
    return {
      orbiter,
      tank,
      srbL: srb,
      srbR: srb.clone(),
      engines: [engine, engine.clone(), engine.clone()],
    };
  }, [scene]);

  // Materiales: el GLB trae casi todo con metalness/roughness por defecto.
  // Los ajustamos para que respondan bien a la iluminación (PBR).
  useEffect(() => {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std.isMeshStandardMaterial) continue;
        std.metalness = Math.min(std.metalness, 0.15);
        std.roughness = Math.max(std.roughness, 0.55);
        std.envMapIntensity = 0.9;
      }
    });
  }, [scene]);

  return (
    <group {...props}>
      {/* Subimos el conjunto para que la base de los SRB toque la plataforma (y = 0)
          y lo ponemos de pie: rotar +90° en Z lleva el eje X del modelo a +Y. */}
      <group position-y={-LAYOUT.lowestX * SHUTTLE_SCALE} rotation-z={Math.PI / 2} scale={SHUTTLE_SCALE}>
        <Part object={parts.tank} position={LAYOUT.tank} />
        <Part object={parts.srbL} position={[LAYOUT.srbX, LAYOUT.srbOffsetY, 0]} />
        <Part object={parts.srbR} position={[LAYOUT.srbX, -LAYOUT.srbOffsetY, 0]} />
        <Part object={parts.orbiter} position={LAYOUT.orbiter} />
        {parts.engines.map((engine, i) => (
          <Part key={i} object={engine} position={LAYOUT.engines[i]} />
        ))}
      </group>
    </group>
  );
}

useGLTF.preload(CONFIG.assets.shuttle, false, true);
