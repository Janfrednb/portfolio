"use client";

import { forwardRef, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { LAPTOP } from "./laptopSpec";
import { TIMELINE, ease, env, fadeObject, range, scroll } from "./progress";

export { LAPTOP } from "./laptopSpec";

/**
 * Losa de aluminio: rectángulo de esquinas redondeadas extruido con un
 * pequeño bisel en los cantos (el borde "suave" característico del aluminio
 * mecanizado). Va de y = 0 a y = t.
 */
function roundedSlab(w: number, d: number, t: number, r: number, bevel: number) {
  const W = w / 2 - bevel;
  const D = d / 2 - bevel;
  const R = Math.max(0.001, r - bevel);
  const s = new THREE.Shape();
  s.moveTo(-W + R, -D);
  s.lineTo(W - R, -D);
  s.quadraticCurveTo(W, -D, W, -D + R);
  s.lineTo(W, D - R);
  s.quadraticCurveTo(W, D, W - R, D);
  s.lineTo(-W + R, D);
  s.quadraticCurveTo(-W, D, -W, D - R);
  s.lineTo(-W, -D + R);
  s.quadraticCurveTo(-W, -D, -W + R, -D);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: t - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Extruido en Z → lo tumbamos para que el grosor quede en Y.
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  g.computeVertexNormals();
  return g;
}

/** Rejilla de altavoz: puntos perforados en un canvas (alpha). */
function makeGrilleTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  for (let y = 6; y < 512; y += 9) {
    for (let x = 6; x < 64; x += 9) {
      ctx.beginPath();
      ctx.arc(x + ((y / 9) % 2) * 4.5, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return new THREE.CanvasTexture(c);
}

/** Fondo de pantalla cuando se enciende: degradados con los colores del sitio. */
function makeWallpaper() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 664;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0b0b10";
  ctx.fillRect(0, 0, c.width, c.height);
  const blob = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(11,11,16,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
  };
  blob(260, 520, 520, "rgba(124,58,237,0.85)");
  blob(760, 420, 480, "rgba(217,70,239,0.75)");
  blob(900, 680, 360, "rgba(249,115,22,0.6)");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* Teclado: 6 filas (la primera, de función, más baja). */
const KEY_ROWS = [
  { n: 14, h: 0.09 },
  { n: 14, h: 0.17 },
  { n: 14, h: 0.17 },
  { n: 13, h: 0.17 },
  { n: 12, h: 0.17 },
  { n: 10, h: 0.17, space: true },
];

/** Estado del portátil en un frame: opacidad (0-1) y apertura de la tapa (0-1). */
export type LaptopState = { opacity: number; open: number };

/** Estado durante la INTRO: se materializa al final del morph y se abre. */
export function introLaptopState(): LaptopState {
  const p = scroll.current;
  const morphT = range(p, TIMELINE.morph);
  return {
    // Las partículas se apagan a la vez que esto aparece.
    opacity: env.reducedMotion ? morphT : range(morphT, [0.78, 0.95]),
    open: ease.inOutCubic(range(p, TIMELINE.lid)),
  };
}

type Props = {
  /** Se llama cada frame. */
  state?: () => LaptopState;
  /** DOM que se muestra en la pantalla (drei <Html transform>). */
  screenContent?: ReactNode;
  /** Escala del DOM: 1px = distanceFactor/400 unidades (ver screenPixels). */
  distanceFactor?: number;
};

/**
 * El portátil. `screenRef` apunta al plano de la pantalla (la cámara de la
 * fase 6 lo usa para el zoom). Los hijos se montan SOBRE la pantalla.
 */
const Laptop = forwardRef<THREE.Mesh, Props>(function Laptop({ state = introLaptopState, screenContent, distanceFactor = 1 }, screenRef) {
  const group = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const keys = useRef<THREE.InstancedMesh>(null);
  const screenMat = useRef<THREE.MeshBasicMaterial>(null);

  const geo = useMemo(
    () => ({
      base: roundedSlab(LAPTOP.w, LAPTOP.d, LAPTOP.baseT, LAPTOP.corner, 0.018),
      lid: roundedSlab(LAPTOP.w, LAPTOP.d, LAPTOP.lidT, LAPTOP.corner, 0.012),
      key: new THREE.BoxGeometry(1, 0.012, 1),
    }),
    [],
  );
  const grille = useMemo(() => makeGrilleTexture(), []);
  const wallpaper = useMemo(() => makeWallpaper(), []);
  const keyCount = KEY_ROWS.reduce((a, r) => a + r.n, 0);

  // Teclas: una sola InstancedMesh (1 draw call para ~77 teclas).
  useLayoutEffect(() => {
    const mesh = keys.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const kbW = 2.62;
    const gap = 0.022;
    let z = -LAPTOP.d / 2 + 0.2;
    let i = 0;
    for (const row of KEY_ROWS) {
      // Ancho de tecla para que la fila mida exactamente kbW. La barra
      // espaciadora vale 4 teclas + 3 huecos.
      const unit = row.space ? (kbW - gap * (row.n + 2)) / (row.n + 3) : (kbW - gap * (row.n - 1)) / row.n;
      // La fila inferior lleva una barra espaciadora que ocupa 4 teclas.
      const widths = row.space
        ? Array.from({ length: row.n }, (_, k) => (k === 4 ? unit * 4 + gap * 3 : unit))
        : Array.from({ length: row.n }, () => unit);
      const total = widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1);
      let x = -total / 2;
      for (const w of widths) {
        m.compose(new THREE.Vector3(x + w / 2, LAPTOP.baseT + 0.004, z + row.h / 2), q, new THREE.Vector3(w, 1, row.h));
        mesh.setMatrixAt(i++, m);
        x += w + gap;
      }
      z += row.h + gap;
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const { opacity, open: openT } = state();
    fadeObject(g, opacity);
    if (!g.visible) return;

    // Tapa: rotación negativa en X alrededor de la bisagra = abrir.
    if (lid.current) lid.current.rotation.set(-LAPTOP.openAngle * openT, 0, 0);

    // La pantalla se enciende en la segunda mitad de la apertura.
    if (screenMat.current) {
      const power = range(openT, [0.55, 1]);
      screenMat.current.color.setScalar(power);
    }
  });

  const { w, d, baseT, screen } = LAPTOP;
  const aluminum = (
    <meshStandardMaterial color="#d3d5da" metalness={0.85} roughness={0.32} envMapIntensity={1.1} />
  );

  return (
    <group ref={group} position={LAPTOP.position} rotation={[0, LAPTOP.rotationY, 0]} visible={false}>
      {/* ── Base ── */}
      <mesh geometry={geo.base}>{aluminum}</mesh>
      {/* Hueco del teclado (más oscuro) */}
      <mesh position={[0, baseT + 0.001, -d / 2 + 0.2 + 0.525]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.68, 1.1]} />
        <meshStandardMaterial color="#1b1c20" roughness={0.8} />
      </mesh>
      <instancedMesh ref={keys} args={[geo.key, undefined, keyCount]}>
        <meshStandardMaterial color="#0d0d10" roughness={0.55} />
      </instancedMesh>
      {/* Rejillas de altavoz a ambos lados del teclado */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.43, baseT + 0.001, -d / 2 + 0.725]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.12, 1.0]} />
          <meshStandardMaterial color="#202126" alphaMap={grille} transparent roughness={0.9} />
        </mesh>
      ))}
      {/* Trackpad grande (vidrio) */}
      <mesh position={[0, baseT + 0.001, d / 2 - 0.52]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.45, 0.86]} />
        <meshStandardMaterial color="#c2c4ca" metalness={0.6} roughness={0.18} />
      </mesh>
      {/* Bisagra oscura en el borde trasero */}
      <mesh position={[0, baseT + 0.012, -d / 2 + 0.03]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.032, 0.032, w * 0.78, 16]} />
        <meshStandardMaterial color="#17181b" metalness={0.6} roughness={0.4} />
      </mesh>

      {/* ── Tapa: el grupo está EN la bisagra (borde trasero de la base) ── */}
      <group ref={lid} position={[0, baseT + 0.004, -d / 2]}>
        {/* Carcasa desplazada +d/2 en Z para que gire desde su borde */}
        <mesh geometry={geo.lid} position={[0, 0, d / 2]}>
          {aluminum}
        </mesh>
        {/* Cristal negro interior (biseles finos). Mira hacia -Y (hacia la base). */}
        <mesh position={[0, -0.001, d / 2]} rotation-x={Math.PI / 2}>
          <planeGeometry args={[w - 0.05, d - 0.05]} />
          <meshStandardMaterial color="#050506" metalness={0.2} roughness={0.12} />
        </mesh>
        {/* Pantalla. Abierta, su +Z local mira a la cámara y su +Y local hacia arriba. */}
        <mesh ref={screenRef} position={[0, -0.002, d / 2 + LAPTOP.screenOffset]} rotation-x={Math.PI / 2}>
          <planeGeometry args={[screen.w, screen.h]} />
          <meshBasicMaterial ref={screenMat} map={wallpaper} color="#000" toneMapped={false} />
          {/* Muesca de la cámara */}
          <mesh position={[0, screen.h / 2 - 0.028, 0.0005]}>
            <planeGeometry args={[0.24, 0.056]} />
            <meshBasicMaterial color="#000" />
          </mesh>
          {screenContent && (
            /* DOM real sobre el plano de la pantalla (CSS 3D transform). Ligeramente
               delante (+z) para no pelearse con el plano en el depth. */
            <Html
              transform
              distanceFactor={distanceFactor}
              position={[0, 0, 0.002]}
              zIndexRange={[10, 0]}
              pointerEvents="none"
              style={{ pointerEvents: "none" }}
            >
              {screenContent}
            </Html>
          )}
        </mesh>
      </group>
    </group>
  );
});

export default Laptop;
