"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { LAPTOP } from "./laptopSpec";
import { useIsDark } from "../useIsDark";
import { TIMELINE, env, hash, range, rocketRoll, rocketY, scroll } from "./progress";

/* ──────────────────────────────────────────────────────────────
 * MORPH: TRANSBORDADOR → PARTÍCULAS → PORTÁTIL
 *
 * Cada partícula tiene un ORIGEN (un punto de la superficie real del modelo
 * de la NASA) y un DESTINO (un punto de la superficie del portátil cerrado).
 * El vertex shader mezcla ambos con un progreso propio por partícula:
 *
 *   e = easeInOut((t - retraso) / (1 - MAX_DELAY))
 *   s = sin(π·e)            → 0 al inicio, 1 a la mitad, 0 al final
 *   pos = mix(origen, destino, e)
 *       + giro alrededor del eje vertical de ángulo ∝ s   (remolino)
 *       + dirección aleatoria · s · SCATTER               (dispersión)
 *
 * Como s vale 0 en los extremos, la nube coincide EXACTAMENTE con el
 * transbordador al empezar y con el portátil al terminar, y entre medias
 * explota en un remolino. Los retrasos crecen con la altura: el cohete se
 * deshace desde las toberas hacia la punta.
 * Todo en GPU: la CPU solo actualiza `uT` cada frame.
 * ────────────────────────────────────────────────────────────── */

const MAX_DELAY = 0.3;
const SWIRL_TURNS = 1.1;
const SCATTER = 1.8;
/** Centro del remolino: entre el transbordador y el portátil. */
const CENTER = new THREE.Vector3(0, LAPTOP.position.y, 0);

const vertexShader = /* glsl */ `
  attribute vec3 aTo;
  attribute vec3 aDir;
  attribute float aDelay;
  attribute vec3 aColor;
  uniform float uT;
  uniform float uSize;
  uniform float uPxScale;
  uniform vec3 uCenter;
  varying vec3 vColor;
  varying float vAlpha;

  const float PI = 3.14159265;

  void main() {
    float e = clamp((uT - aDelay) / (1.0 - ${MAX_DELAY.toFixed(2)}), 0.0, 1.0);
    e = e < 0.5 ? 4.0 * e * e * e : 1.0 - pow(-2.0 * e + 2.0, 3.0) / 2.0;
    float s = sin(PI * e);

    vec3 p = mix(position, aTo, e);
    // Remolino alrededor del eje vertical que pasa por uCenter.
    float angle = s * ${SWIRL_TURNS.toFixed(2)} * 2.0 * PI * (0.7 + aDelay);
    vec2 d = p.xz - uCenter.xz;
    float c = cos(angle), sn = sin(angle);
    p.xz = uCenter.xz + vec2(d.x * c - d.y * sn, d.x * sn + d.y * c);
    // Dispersión.
    p += aDir * s * ${SCATTER.toFixed(2)};

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (1.0 + s * 0.9) * uPxScale / -mv.z;

    vColor = aColor;
    // Entran rápido sobre la superficie del cohete y se apagan cuando
    // el portátil sólido ya está ahí.
    vAlpha = smoothstep(0.0, 0.05, uT) * (1.0 - smoothstep(0.8, 0.97, uT));
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    if (a * vAlpha < 0.004) discard;
    // Núcleo más claro: punto de luz.
    vec3 col = mix(vColor, vec3(1.0), smoothstep(0.25, 0.0, d) * 0.5);
    gl_FragColor = vec4(col, a * vAlpha);
  }
`;

/** Paleta del sitio: marca + degradado violeta → fucsia → naranja + blanco. */
function palette() {
  const brand = getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim() || "#d946ef";
  return [brand, brand, "#a855f7", "#7c3aed", "#f97316", "#ffffff"].map((c) => new THREE.Color(c));
}

/**
 * Puntos sobre la superficie real del transbordador, en coordenadas de mundo
 * tal y como está al empezar el morph. Reparte las muestras entre las mallas
 * en proporción a su área (para que la densidad sea uniforme).
 */
function sampleShuttle(rig: THREE.Object3D, count: number) {
  rig.updateWorldMatrix(true, true);
  const toRig = rig.matrixWorld.clone().invert();
  const m0 = TIMELINE.morph[0];
  const atMorph = new THREE.Matrix4().compose(
    new THREE.Vector3(0, rocketY(m0), 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rocketRoll(m0), 0)),
    new THREE.Vector3(1, 1, 1),
  );

  const parts: { sampler: MeshSurfaceSampler; matrix: THREE.Matrix4; area: number }[] = [];
  rig.traverse((o) => {
    const mesh = o as THREE.Mesh;
    // Solo las mallas del modelo (las llamas usan ShaderMaterial y no cuentan).
    if (!mesh.isMesh || (mesh.material as THREE.Material).type === "ShaderMaterial") return;
    const matrix = new THREE.Matrix4().multiplyMatrices(toRig, mesh.matrixWorld).premultiply(atMorph);
    const sampler = new MeshSurfaceSampler(mesh).build();
    const dist = sampler.distribution!;
    const scale = matrix.getMaxScaleOnAxis();
    parts.push({ sampler, matrix, area: dist[dist.length - 1] * scale * scale });
  });

  const total = parts.reduce((a, p) => a + p.area, 0);
  const out = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  let i = 0;
  let acc = 0;
  parts.forEach((part, k) => {
    acc += part.area;
    const end = k === parts.length - 1 ? count : Math.round((acc / total) * count);
    for (; i < end; i++) {
      part.sampler.sample(v);
      v.applyMatrix4(part.matrix).toArray(out, i * 3);
    }
  });
  return out;
}

/** Punto en la superficie de una caja (cara elegida en proporción a su área). */
function onBox(out: THREE.Vector3, i: number, size: THREE.Vector3, center: THREE.Vector3) {
  const [u, v, w, s] = [hash(i, 31), hash(i, 32), hash(i, 33), hash(i, 34)];
  const { x: X, y: Y, z: Z } = size;
  const areas = [Y * Z, X * Z, X * Y];
  const pick = w * (areas[0] + areas[1] + areas[2]);
  const sign = s < 0.5 ? -0.5 : 0.5;
  if (pick < areas[0]) out.set(sign * X, (u - 0.5) * Y, (v - 0.5) * Z);
  else if (pick < areas[0] + areas[1]) out.set((u - 0.5) * X, sign * Y, (v - 0.5) * Z);
  else out.set((u - 0.5) * X, (v - 0.5) * Y, sign * Z);
  return out.add(center);
}

/** Puntos sobre el portátil CERRADO, en coordenadas de mundo. */
function sampleLaptop(count: number) {
  const out = new Float32Array(count * 3);
  const p = new THREE.Vector3();
  const { w, d, baseT, lidT } = LAPTOP;
  const base = { size: new THREE.Vector3(w, baseT, d), center: new THREE.Vector3(0, baseT / 2, 0) };
  const lid = { size: new THREE.Vector3(w, lidT, d), center: new THREE.Vector3(0, baseT + 0.004 + lidT / 2, 0) };
  const matrix = new THREE.Matrix4().compose(
    LAPTOP.position,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, LAPTOP.rotationY, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  for (let i = 0; i < count; i++) {
    const part = hash(i, 35) < 0.5 ? base : lid;
    onBox(p, i, part.size, part.center).applyMatrix4(matrix).toArray(out, i * 3);
  }
  return out;
}

function buildGeometry(rig: THREE.Object3D, count: number) {
  const from = sampleShuttle(rig, count);
  const to = sampleLaptop(count);
  const dirs = new Float32Array(count * 3);
  const delays = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const colorList = palette();
  const v = new THREE.Vector3();
  const baseY = rocketY(TIMELINE.morph[0]);
  for (let i = 0; i < count; i++) {
    // Dirección uniforme en la esfera, con largo variable.
    const theta = hash(i, 41) * Math.PI * 2;
    const z = hash(i, 42) * 2 - 1;
    const r = Math.sqrt(1 - z * z);
    v.set(Math.cos(theta) * r, z, Math.sin(theta) * r).multiplyScalar(0.35 + hash(i, 43) * 0.65);
    v.toArray(dirs, i * 3);
    // Retraso: las de abajo (toberas) arrancan antes que las de la punta.
    const height = Math.min(1, Math.max(0, (from[i * 3 + 1] - baseY) / 4.1));
    delays[i] = (height * 0.65 + hash(i, 44) * 0.35) * MAX_DELAY;
    colorList[Math.floor(hash(i, 45) * colorList.length)].toArray(colors, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(from, 3));
  g.setAttribute("aTo", new THREE.BufferAttribute(to, 3));
  g.setAttribute("aDir", new THREE.BufferAttribute(dirs, 3));
  g.setAttribute("aDelay", new THREE.BufferAttribute(delays, 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  return g;
}

type Props = { rig: RefObject<THREE.Group | null>; count: number };

export default function MorphParticles({ rig, count }: Props) {
  const points = useRef<THREE.Points>(null);
  const ready = useRef(false);
  const scheduled = useRef(false);
  const isDark = useIsDark();

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uT: { value: 0 },
          uSize: { value: 0.045 },
          uPxScale: { value: 1 },
          uCenter: { value: CENTER },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ camera, gl }) => {
    const pts = points.current;
    if (!pts) return;
    const t = range(scroll.current, TIMELINE.morph);
    pts.visible = !env.reducedMotion && t > 0 && t < 1;

    // Muestreo (~35 ms): se hace en un momento ocioso en cuanto el modelo
    // está cargado, mucho antes de llegar al morph. Si aún no ocurrió cuando
    // hace falta, se hace en el acto.
    const model = rig.current;
    if (!ready.current && model && model.children.length > 0) {
      const build = () => {
        if (ready.current || !points.current) return;
        points.current.geometry.dispose();
        points.current.geometry = buildGeometry(model, count);
        ready.current = true;
      };
      if (t > 0) build();
      else if (!scheduled.current) {
        scheduled.current = true;
        if ("requestIdleCallback" in window) requestIdleCallback(build, { timeout: 3000 });
        else setTimeout(build, 500);
      }
    }
    if (!pts.visible || !ready.current) {
      pts.visible = false;
      return;
    }

    const mat = pts.material as THREE.ShaderMaterial;
    mat.uniforms.uT.value = t;
    const cam = camera as THREE.PerspectiveCamera;
    mat.uniforms.uPxScale.value = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    // Aditivo brilla sobre fondo oscuro; sobre blanco desaparecería → normal.
    const blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (mat.blending !== blending) {
      mat.blending = blending;
      mat.needsUpdate = true;
    }
  });

  return <points ref={points} material={material} frustumCulled={false} visible={false} renderOrder={3} />;
}
