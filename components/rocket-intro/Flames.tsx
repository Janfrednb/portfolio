"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { NOZZLES, type Nozzle } from "./Shuttle";
import { NOISE_GLSL } from "./shaders";
import { TIMELINE, env, ignitionSRB, ignitionSSME, range, scroll } from "./progress";

/* ──────────────────────────────────────────────────────────────
 * SHADER DE LLAMA
 * La llama es un cilindro abierto que cuelga de la tobera (y = 0 → tobera,
 * y = -1 → punta). El color NO viene de una textura: se calcula por píxel.
 *
 *  - `along`  (0 en la tobera → 1 en la punta) decide cuánto se ha enfriado.
 *  - `facing` = |normal · vista|: 1 en el centro visual del cilindro, 0 en los
 *    bordes de la silueta → bordes suaves, aspecto "volumétrico".
 *  - fbm(posición − tiempo) desplazado hacia abajo = turbulencia que fluye.
 *  - heat = forma · (1 − along) → mapea a núcleo blanco → medio → naranja.
 *  - Mach diamonds (solo SSME): bandas brillantes periódicas en el núcleo.
 * Se dibuja con AdditiveBlending: la luz se SUMA, como el fuego real.
 * ────────────────────────────────────────────────────────────── */
const vertexShader = /* glsl */ `
  ${NOISE_GLSL}
  uniform float uTime;
  uniform float uSeed;
  uniform float uWobble;
  varying float vAlong;
  varying float vAngle;
  varying vec3 vNormalV;
  varying vec3 vViewV;

  void main() {
    vec3 p = position;
    vAlong = clamp(-p.y, 0.0, 1.0);
    vAngle = atan(p.z, p.x);
    // Silueta ondulante: más movimiento lejos de la tobera.
    float wob = snoise(vec3(p.y * 3.0 + uTime * 7.0, vAngle * 0.8, uSeed));
    p.xz *= 1.0 + wob * uWobble * vAlong;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  ${NOISE_GLSL}
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform float uDiamonds;
  uniform vec3 uCore;
  uniform vec3 uMid;
  uniform vec3 uOuter;
  varying float vAlong;
  varying float vAngle;
  varying vec3 vNormalV;
  varying vec3 vViewV;

  void main() {
    float facing = abs(dot(vNormalV, vViewV));
    // Turbulencia que "corre" hacia abajo.
    float n = fbm(vec3(vAngle * 1.2, vAlong * 3.5 - uTime * 5.5, uSeed + uTime * 0.6));
    // Forma: fuerte cerca de la tobera, se deshace hacia la punta con el ruido.
    float body = 1.0 - smoothstep(0.15, 1.0, vAlong + n * 0.28);
    float shape = pow(facing, 0.9) * body;

    float heat = clamp(shape * 1.35 - vAlong * 0.45 + n * 0.1, 0.0, 1.0);
    vec3 col = mix(uOuter, uMid, smoothstep(0.08, 0.5, heat));
    col = mix(col, uCore, smoothstep(0.55, 0.92, heat));

    // Mach diamonds: bandas en el núcleo de los SSME.
    float diamonds = smoothstep(0.75, 1.0, sin(vAlong * 34.0 - 1.2)) * (1.0 - vAlong) * pow(facing, 6.0);
    col += uCore * diamonds * uDiamonds;

    float alpha = shape * uIntensity;
    // Valores > 1 a propósito: el Bloom de la fase 7 los hará brillar.
    gl_FragColor = vec4(col * alpha * 2.4, alpha);
  }
`;

type FlameStyle = {
  core: string;
  mid: string;
  outer: string;
  diamonds: number;
  /** radio de la punta respecto a la tobera (>1 = el penacho se abre) */
  tipRadius: number;
  /** largo máximo en unidades de escena */
  length: number;
  wobble: number;
};

export const FLAME_STYLES: Record<Nozzle["kind"], FlameStyle> = {
  // SRB: combustible sólido → llama enorme, muy brillante, blanco-amarilla.
  srb: { core: "#fffbef", mid: "#ffd27a", outer: "#ff6a1a", diamonds: 0, tipRadius: 1.9, length: 1.9, wobble: 0.22 },
  // SSME: hidrógeno/oxígeno → casi transparente, azulada, con mach diamonds.
  ssme: { core: "#ffffff", mid: "#9fbfff", outer: "#ff8a3d", diamonds: 0.9, tipRadius: 0.55, length: 0.75, wobble: 0.1 },
};

function makeMaterial(style: FlameStyle, seed: number) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: 0 },
      uWobble: { value: style.wobble },
      uDiamonds: { value: style.diamonds },
      uCore: { value: new THREE.Color(style.core) },
      uMid: { value: new THREE.Color(style.mid) },
      uOuter: { value: new THREE.Color(style.outer) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/** Cilindro abierto de alto 1 que cuelga desde y = 0 hasta y = -1. */
function makeGeometry(tipRadius: number) {
  const g = new THREE.CylinderGeometry(1, tipRadius, 1, 32, 24, true);
  g.translate(0, -0.5, 0);
  return g;
}

export default function Flames() {
  const groups = useRef<(THREE.Group | null)[]>([]);

  const flames = useMemo(
    () =>
      NOZZLES.map((nozzle, i) => {
        const style = FLAME_STYLES[nozzle.kind];
        return {
          nozzle,
          style,
          // Dos capas: penacho exterior ancho y suave + núcleo estrecho y caliente.
          outer: { geometry: makeGeometry(style.tipRadius), material: makeMaterial(style, i * 3.1) },
          inner: { geometry: makeGeometry(style.tipRadius * 0.5), material: makeMaterial(style, i * 3.1 + 11) },
        };
      }),
    [],
  );

  useFrame(({ clock }) => {
    const p = scroll.current;
    const t = clock.elapsedTime;
    const climb = range(p, TIMELINE.liftoff);
    const ign = { srb: ignitionSRB(p), ssme: ignitionSSME(p) };

    flames.forEach((f, i) => {
      const g = groups.current[i];
      if (!g) return;
      const k = ign[f.nozzle.kind];
      g.visible = k > 0.001;
      if (!g.visible) return;

      // Parpadeo: dos senos + ruido de alta frecuencia. Sin parpadeo con reduced motion.
      const flicker = env.reducedMotion ? 1 : 1 + Math.sin(t * 41 + i) * 0.05 + Math.sin(t * 23.3 + i * 2) * 0.04;
      // El penacho se alarga al ganar velocidad.
      const len = f.style.length * k * (0.75 + climb * 0.5) * flicker;
      const r = f.nozzle.radius;
      g.scale.set(r, Math.max(len, 0.0001), r);

      for (const layer of [f.outer, f.inner]) {
        layer.material.uniforms.uTime.value = t;
        layer.material.uniforms.uIntensity.value = k * (layer === f.inner ? 1.0 : 0.75);
      }
    });
  });

  return (
    <group>
      {flames.map((f, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el;
          }}
          position={f.nozzle.position}
          visible={false}
        >
          {/* renderOrder > humo: la luz de la llama se suma ENCIMA del humo */}
          <mesh geometry={f.outer.geometry} material={f.outer.material} frustumCulled={false} renderOrder={3} />
          <mesh
            geometry={f.inner.geometry}
            material={f.inner.material}
            scale={[0.55, 0.8, 0.55]}
            frustumCulled={false}
            renderOrder={4}
          />
        </group>
      ))}
    </group>
  );
}
