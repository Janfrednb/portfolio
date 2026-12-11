"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useFBO } from "@react-three/drei";
import * as THREE from "three";
import { NOZZLES } from "./Shuttle";
import { NOISE_GLSL } from "./shaders";
import { FLAME_STYLES } from "./Flames";
import { useIsDark } from "../useIsDark";
import {
  CONFIG,
  TIMELINE,
  env,
  hash,
  ignitionSRB,
  ignitionSSME,
  progressAtY,
  range,
  rocketRoll,
  rocketY,
  scroll,
} from "./progress";

/* ──────────────────────────────────────────────────────────────
 * HUMO — un solo InstancedMesh (1 draw call) con 4 capas:
 *   0 CLOUD  nube de lanzamiento: nace en la plataforma durante la ignición
 *            y se expande HACIA LOS LADOS y hacia arriba (cúmulos).
 *   1 COLUMN columnas de escape: una "cinta" de puffs bajo cada tobera.
 *   2 VAPOR  vapor en ralentí antes de encender (venteo del tanque + base).
 *   3 WISP   volutas finas y tenues en los bordes de la nube.
 *   4 TRAIL  estela: puffs que se quedan "pintados" en el cielo a lo largo
 *            del camino del cohete (se emiten a altura uniforme).
 *
 * Cada partícula es un quad que mira a cámara (billboard) y TODO su
 * movimiento se calcula en el vertex shader a partir de uniforms (progreso,
 * tiempo, ignición…). La CPU solo actualiza ~10 números por frame.
 *
 * Nube y volutas dependen del PROGRESO (determinista: al hacer scroll atrás
 * se "des-forma"). Columnas y vapor dependen del TIEMPO (flujo continuo),
 * y su intensidad depende del progreso.
 * ────────────────────────────────────────────────────────────── */

const LAYER = { CLOUD: 0, COLUMN: 1, VAPOR: 2, WISP: 3, TRAIL: 4 } as const;
const STYLE_LENGTH = { srb: FLAME_STYLES.srb.length, ssme: FLAME_STYLES.ssme.length };

const vertexShader = /* glsl */ `
  ${NOISE_GLSL}
  attribute float aLayer;
  attribute vec4 aRand;
  attribute vec4 aData;

  uniform float uP;
  uniform float uTime;
  uniform float uIgnSRB;
  uniform float uIgnSSME;
  uniform float uRocketY;
  uniform float uClimb;
  uniform float uFade;
  uniform float uRoll;
  uniform vec4 uNozzles[${NOZZLES.length}];

  varying vec2 vUv;
  varying float vAlpha;
  varying float vWarm;
  varying float vUp;
  varying float vViewZ;

  const float PI = 3.14159265;

  void main() {
    vec3 center = vec3(0.0);
    float size = 0.0;
    float alpha = 0.0;
    float warm = 0.0;
    float spin = 0.0;

    if (aLayer > 3.5) {
      // ── TRAIL: aData = (p de emisión, vida, altura de emisión) ──
      float age = (uP - aData.x) / aData.y;
      if (age > 0.0 && age < 1.0) {
        float grow = 1.0 - pow(1.0 - age, 2.0);
        center = vec3((aRand.x - 0.5) * 0.25, aData.z - 0.9, 0.3 + (aRand.y - 0.5) * 0.25);
        // Se expande, se cae un poco y la deriva el viento (+x).
        center += vec3((aRand.z - 0.5) * 0.9 + 0.7, -0.35 + (aRand.w - 0.5) * 0.4, (aRand.x - 0.5) * 0.6) * grow;
        size = (0.7 + aRand.w * 0.5) * (0.6 + grow * 2.4);
        alpha = smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.5, 1.0, age)) * 0.9;
        warm = (1.0 - smoothstep(0.0, 0.08, age)) * 0.9;
        spin = aRand.w * 6.2832 + age * (aRand.y - 0.5) * 1.5;
      }
    } else if (aLayer < 0.5 || aLayer > 2.5) {
      // ── CLOUD / WISP: edad según el progreso ──
      bool wisp = aLayer > 2.5;
      float age = (uP - aData.x) / aData.y;
      if (age > 0.0 && age < 1.0) {
        float grow = 1.0 - pow(1.0 - age, 2.5);       // rápido al inicio, luego frena
        vec3 dir = normalize(vec3(aData.z, 0.0, (aRand.y - 0.5) * 1.6));
        float reach = grow * (1.3 + aRand.x * (wisp ? 5.2 : 3.6));
        float rise = grow * (0.2 + aRand.z * (wisp ? 2.6 : 1.6)) * (0.45 + 0.55 * reach / 5.0);
        center = vec3(0.0, 0.08, 0.3) + dir * reach + vec3(0.0, rise, 0.0);
        // Remolino lento para que la nube "respire" aunque no haya scroll.
        vec3 churn = vec3(
          snoise(vec3(aRand.xy * 9.0, uTime * 0.12)),
          snoise(vec3(aRand.zw * 9.0, uTime * 0.12 + 7.0)) * 0.6,
          snoise(vec3(aRand.yx * 9.0, uTime * 0.12 + 3.0)));
        center += churn * 0.14 * grow;
        size = (wisp ? 0.32 : 0.55 + aRand.w * 0.65) * (0.3 + grow * (wisp ? 1.7 : 2.5));
        alpha = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.6, 1.0, age)) * (wisp ? 0.3 : 0.85);
        // Cerca de la llama: iluminado en naranja.
        warm = (1.0 - smoothstep(0.2, 1.5, reach)) * uIgnSRB * (1.0 - age * 0.8);
        spin = aRand.w * 6.2832 + age * (aRand.x - 0.5) * 2.0;
      }
    } else if (aLayer < 1.5) {
      // ── COLUMN: cinta continua bajo cada tobera ──
      vec4 nz = uNozzles[int(aData.x + 0.5)];
      float isSrb = 1.0 - aData.z;
      float ign = mix(uIgnSSME, uIgnSRB, isSrb);
      float age = fract(uTime * mix(1.3, 0.85, isSrb) + aData.y);
      float len = mix(0.9, 2.6, isSrb) * (0.6 + uClimb * 1.1);
      // El humo empieza donde acaba la llama (misma fórmula de largo que Flames.tsx).
      float flameLen = mix(${STYLE_LENGTH.ssme.toFixed(2)}, ${STYLE_LENGTH.srb.toFixed(2)}, isSrb) * ign * (0.75 + uClimb * 0.5);
      // La tobera gira con el "roll program" del transbordador (rotación en Y).
      float cr = cos(uRoll), sr = sin(uRoll);
      vec3 nzp = vec3(cr * nz.x + sr * nz.z, nz.y, -sr * nz.x + cr * nz.z);
      center = nzp + vec3(0.0, uRocketY, 0.0) - vec3(0.0, flameLen * 0.75 + age * len, 0.0);
      center.xz += (aRand.xy - 0.5) * age * 0.7;
      // En la plataforma el chorro choca con el suelo y sale por los lados.
      float ground = 0.06;
      if (center.y < ground) {
        float over = ground - center.y;
        center.y = ground + over * 0.15;
        center.x += sign(aRand.z - 0.5) * over * 1.7;
        center.z += (aRand.w - 0.5) * over * 0.8;
      }
      size = nz.w * mix(2.2, 3.2, isSrb) + age * mix(0.35, 1.0, isSrb);
      alpha = smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.3) * ign * 0.8;
      warm = pow(1.0 - age, 4.0) * ign;
      spin = aRand.w * 6.2832 + age * 1.5;
    } else {
      // ── VAPOR: ralentí, se apaga al encender ──
      float age = fract(uTime * (0.11 + aRand.x * 0.06) + aData.y);
      bool top = aData.x < 0.5;
      vec3 origin = top ? vec3(0.0, 3.45, 0.0) : vec3((aRand.z - 0.5) * 1.3, 0.1, 0.55 + (aRand.w - 0.5) * 0.7);
      vec3 drift = top ? vec3(0.45 + aRand.z * 0.4, -0.4, (aRand.w - 0.5) * 0.5) : vec3((aRand.z - 0.5) * 1.1, 0.22, 0.3);
      center = origin + drift * age + (top ? vec3(0.0, uRocketY, 0.0) : vec3(0.0));
      size = 0.1 + age * 0.5;
      alpha = sin(age * PI) * 0.26 * (1.0 - max(uIgnSRB, uIgnSSME));
      spin = aRand.w * 6.2832 + age;
    }

    alpha *= uFade;
    if (alpha <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // fuera del clip space → no se dibuja
      return;
    }

    // Billboard: partimos del centro en espacio de vista y abrimos el quad en XY.
    vec4 mv = viewMatrix * vec4(center, 1.0);
    float c = cos(spin), s = sin(spin);
    vec2 corner = mat2(c, -s, s, c) * position.xy;
    mv.xy += corner * size;
    gl_Position = projectionMatrix * mv;

    vUv = uv;
    vAlpha = alpha;
    vWarm = clamp(warm, 0.0, 1.0);
    vUp = clamp(corner.y * 1.6, -1.0, 1.0); // arriba del puff = +1
    vViewZ = mv.z;
  }
`;

const fragmentShader = /* glsl */ `
  #include <packing>
  uniform sampler2D uNoiseTex;
  uniform sampler2D uDepth;
  uniform float uUseDepth;
  uniform float uNear;
  uniform float uFar;
  uniform float uSoft;
  uniform vec2 uRes;
  uniform vec3 uCold;
  uniform vec3 uShadow;
  uniform vec3 uWarm;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vWarm;
  varying float vUp;
  varying float vViewZ;

  void main() {
    vec4 tex = texture2D(uNoiseTex, vUv);
    float a = tex.a * vAlpha;

    // Soft particles: si el puff está muy cerca de la geometría que hay detrás
    // (según el depth buffer), se desvanece → no hay cortes duros contra el cohete.
    if (uUseDepth > 0.5) {
      float d = texture2D(uDepth, gl_FragCoord.xy / uRes).x;
      float sceneZ = perspectiveDepthToViewZ(d, uNear, uFar);
      a *= clamp((vViewZ - sceneZ) / uSoft, 0.0, 1.0);
    }
    if (a < 0.003) discard;

    // Iluminación falsa: arriba lo toca la luz fría, abajo queda en sombra.
    float lit = mix(0.5, 1.0, tex.r) * (0.78 + 0.22 * vUp);
    vec3 col = mix(uShadow, uCold, lit);
    // Desde abajo, la llama tiñe de naranja.
    float w = vWarm * (0.55 + 0.45 * (0.5 - 0.5 * vUp));
    col = mix(col, uWarm, w * 0.85);
    col += uWarm * w * 0.35;

    gl_FragColor = vec4(col, a);
  }
`;

/* Textura de "puff" de humo: caída radial × fbm de value noise (CPU, una vez). */
export function makePuffTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const grid = (x: number, y: number) => hash(x * 157 + y * 311, 7);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const value = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = smooth(x - xi);
    const yf = smooth(y - yi);
    const a = grid(xi, yi);
    const b = grid(xi + 1, yi);
    const c = grid(xi, yi + 1);
    const d = grid(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size;
      const v = j / size;
      let n = 0;
      let amp = 0.5;
      let f = 4;
      for (let o = 0; o < 5; o++) {
        n += value(u * f, v * f) * amp;
        f *= 2;
        amp *= 0.5;
      }
      const r = Math.hypot(u - 0.5, v - 0.5) * 2; // 0 centro → 1 borde
      const falloff = Math.max(0, 1 - r);
      const alpha = Math.min(1, Math.max(0, falloff * falloff * (0.55 + n * 1.1) - 0.08) * 1.6);
      const k = (j * size + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = Math.round(Math.min(1, n * 1.3) * 255); // sombreado
      data[k + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

type Counts = { cloud: number; wisp: number; srbColumn: number; ssmeColumn: number; vapor: number; trail: number };
export const SMOKE_COUNTS: Record<"high" | "low", Counts> = {
  high: { cloud: 260, wisp: 60, srbColumn: 28, ssmeColumn: 14, vapor: 40, trail: 120 },
  low: { cloud: 120, wisp: 24, srbColumn: 16, ssmeColumn: 8, vapor: 20, trail: 60 },
};

/** Construye los atributos por instancia. Todo determinista (hash), sin Math.random. */
function buildInstances(counts: Counts) {
  const layers: number[] = [];
  const rands: number[] = [];
  const datas: number[] = [];
  let id = 0;
  const push = (layer: number, data: [number, number, number, number]) => {
    layers.push(layer);
    rands.push(hash(id, 1), hash(id, 2), hash(id, 3), hash(id, 4));
    datas.push(...data);
    id++;
  };

  const [ig0, ig1] = TIMELINE.ignition;
  const ssmeStart = ig0;
  const srbStart = ig0 + (ig1 - ig0) * 0.6;
  const lo0 = TIMELINE.liftoff[0];

  // Nube: 15% nace con los SSME (nube pequeña), el resto con los SRB.
  for (let i = 0; i < counts.cloud; i++) {
    const k = i / counts.cloud;
    const emit = k < 0.15 ? ssmeStart + (srbStart - ssmeStart) * (k / 0.15) : srbStart + (lo0 + 0.12 - srbStart) * Math.pow((k - 0.15) / 0.85, 1.3);
    const side = hash(i, 9) < 0.5 ? -1 : 1;
    push(LAYER.CLOUD, [emit, 0.3 + hash(i, 10) * 0.08, side, 0]);
  }
  for (let i = 0; i < counts.wisp; i++) {
    const emit = srbStart + (lo0 + 0.14 - srbStart) * (i / counts.wisp);
    push(LAYER.WISP, [emit, 0.26, hash(i, 11) < 0.5 ? -1 : 1, 0]);
  }
  NOZZLES.forEach((nozzle, n) => {
    const count = nozzle.kind === "srb" ? counts.srbColumn : counts.ssmeColumn;
    for (let i = 0; i < count; i++) push(LAYER.COLUMN, [n, i / count, nozzle.kind === "srb" ? 0 : 1, 0]);
  });
  for (let i = 0; i < counts.vapor; i++) push(LAYER.VAPOR, [i % 2, i / counts.vapor, 0, 0]);
  // Estela: espaciado uniforme en ALTURA (no en progreso), así no hay huecos
  // cuando el cohete va rápido. progressAtY() invierte la curva de ascenso.
  for (let i = 0; i < counts.trail; i++) {
    const y = 0.6 + (i / counts.trail) * (CONFIG.rocketAltitude * 0.95);
    push(LAYER.TRAIL, [progressAtY(y), 0.2 + hash(i, 12) * 0.06, y, 0]);
  }

  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("uv", quad.getAttribute("uv"));
  geometry.setAttribute("aLayer", new THREE.InstancedBufferAttribute(new Float32Array(layers), 1));
  geometry.setAttribute("aRand", new THREE.InstancedBufferAttribute(new Float32Array(rands), 4));
  geometry.setAttribute("aData", new THREE.InstancedBufferAttribute(new Float32Array(datas), 4));
  geometry.instanceCount = id;
  return geometry;
}

export default function Smoke({ quality }: { quality: "high" | "low" }) {
  const mesh = useRef<THREE.Mesh>(null);
  const isDark = useIsDark();
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => buildInstances(SMOKE_COUNTS[quality]), [quality]);
  const noiseTex = useMemo(() => makePuffTexture(), []);

  // Depth pre-pass a media resolución para las soft particles.
  const depthTarget = useFBO(Math.max(1, Math.round(size.width * dpr * 0.5)), Math.max(1, Math.round(size.height * dpr * 0.5)), {
    depthBuffer: true,
  });

  const uniforms = useMemo(
    () => ({
      uP: { value: 0 },
      uTime: { value: 0 },
      uIgnSRB: { value: 0 },
      uIgnSSME: { value: 0 },
      uRocketY: { value: 0 },
      uClimb: { value: 0 },
      uFade: { value: 1 },
      uRoll: { value: 0 },
      uNozzles: { value: NOZZLES.map((n) => new THREE.Vector4(n.position.x, n.position.y, n.position.z, n.radius)) },
      uNoiseTex: { value: noiseTex },
      uDepth: { value: null as THREE.Texture | null },
      uUseDepth: { value: 0 },
      uNear: { value: 0.1 },
      uFar: { value: 300 },
      uSoft: { value: 0.35 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uCold: { value: new THREE.Color() },
      uShadow: { value: new THREE.Color() },
      uWarm: { value: new THREE.Color("#ffad5c") },
    }),
    [noiseTex],
  );

  // Colores según el tema: en modo claro el humo necesita más contraste.
  useEffect(() => {
    const mat = mesh.current?.material as THREE.ShaderMaterial | undefined;
    if (!mat) return;
    mat.uniforms.uCold.value.set(isDark ? "#d3d7e0" : "#c4c8d2");
    mat.uniforms.uShadow.value.set(isDark ? "#3e434f" : "#7d828e");
  }, [isDark]);

  useFrame(({ gl, scene, camera, clock }) => {
    const m = mesh.current;
    if (!m) return;
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    const p = scroll.current;
    const cam = camera as THREE.PerspectiveCamera;

    u.uP.value = p;
    u.uTime.value = env.reducedMotion ? 0 : clock.elapsedTime;
    u.uIgnSRB.value = ignitionSRB(p);
    u.uIgnSSME.value = ignitionSSME(p);
    u.uRocketY.value = rocketY(p);
    u.uRoll.value = rocketRoll(p);
    u.uClimb.value = range(p, TIMELINE.liftoff);
    u.uFade.value = 1 - range(p, [TIMELINE.liftoff[1] - 0.04, TIMELINE.liftoff[1]]);
    m.visible = u.uFade.value > 0;
    if (!m.visible) return;

    // Depth pre-pass solo cuando hay humo denso (ignición en marcha).
    const dense = Math.max(u.uIgnSRB.value, u.uIgnSSME.value) > 0;
    u.uUseDepth.value = dense ? 1 : 0;
    if (dense) {
      m.visible = false;
      gl.setRenderTarget(depthTarget);
      gl.clear();
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      m.visible = true;
      u.uDepth.value = depthTarget.depthTexture;
      u.uNear.value = cam.near;
      u.uFar.value = cam.far;
      gl.getDrawingBufferSize(u.uRes.value);
    }
  });

  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} renderOrder={2}>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
