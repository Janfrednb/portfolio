"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { NOISE_GLSL } from "./shaders";
import { makePuffTexture } from "./Smoke";
import { useIsDark } from "../useIsDark";
import { TIMELINE, env, hash, range, scroll } from "./progress";

/* ──────────────────────────────────────────────────────────────
 * "EL CIELO ES EL LÍMITE" SALIENDO DEL HUMO
 *
 * 1) La frase se dibuja en un <canvas> 2D con la fuente del sitio (la que
 *    ya cargó next/font) → textura con mipmaps. Nada se descarga.
 * 2) Un plano con shader propio:
 *    - Disolución por ruido: cada píxel tiene un valor fbm n ∈ [0,1]; el
 *      píxel aparece cuando `reveal` supera n → la frase "se condensa" a
 *      parches irregulares, como humo que se espesa.
 *    - Desenfoque que se aclara: se lee la textura con un "bias" de mipmap
 *      (niveles más pequeños = más borrosos) que baja de 5 → 0.
 *    - Brillo: una segunda lectura muy borrosa (mip alto) sumada como halo.
 *    - Color: gris humo → color de marca a medida que se define.
 * 3) Salida: la máscara se disuelve de arriba abajo y, a la vez, cientos de
 *    partículas que nacen DENTRO de las letras (muestreadas del canvas) suben
 *    y se convierten en humo.
 *
 * El grupo sigue a la cámara (posición + orientación), así la frase queda
 * siempre encuadrada aunque la cámara persiga al cohete.
 * ────────────────────────────────────────────────────────────── */

const DISTANCE = 6; // distancia a la cámara
const PARTICLES = { high: 900, low: 380 };

const textVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const textFragment = /* glsl */ `
  ${NOISE_GLSL}
  uniform sampler2D uMap;
  uniform float uReveal;
  uniform float uExit;
  uniform float uTime;
  uniform float uAspect;
  uniform vec3 uColor;   // color de marca
  uniform vec3 uSmoke;   // gris humo (antes de condensarse)
  uniform float uGlow;   // halo alrededor de las letras
  uniform float uHot;    // cuánto se aclaran las zonas densas (menos en modo claro)
  uniform float uTendril;// intensidad de las volutas
  varying vec2 vUv;

  // Ruido "cresta": líneas finas donde el ruido cruza 0 → hilos de humo.
  float ridge(vec3 p) { return 1.0 - abs(snoise(p)); }

  void main() {
    // Lejos de las letras no hay nada que pintar: descarte barato antes del ruido.
    float far = texture2D(uMap, vUv, 7.5).a;
    if (far < 0.003) discard;

    vec2 p = vec2(vUv.x * uAspect, vUv.y); // coordenadas con aspecto corregido
    float t = uTime;

    // 1) FLUJO: deformación del dominio con dos fbm que suben con el tiempo.
    //    Las letras se leen nítidas pero sus bordes nunca están quietos.
    vec3 q = vec3(p * 1.8, t * 0.07);
    vec2 warp = vec2(
      fbm(q + vec3(0.0, -t * 0.22, 0.0)),
      fbm(q + vec3(5.2, 1.3 - t * 0.22, 2.7))
    );
    float amp = mix(0.10, 0.024, smoothstep(0.0, 0.9, uReveal)) + uExit * 0.09;
    vec2 duv = warp * amp / vec2(uAspect, 1.0);
    duv.y -= uExit * 0.07 * (0.6 + 0.4 * warp.x); // al salir, el humo sube

    // 2) FORMA: núcleo + halo leídos con desenfoque (bias de mipmap).
    float blur = (1.0 - uReveal) * 3.5 + uExit * 2.5;
    float core = texture2D(uMap, vUv + duv, blur).a;
    float soft = texture2D(uMap, vUv + duv * 1.8, 3.2 + blur * 0.4).a;
    float near = texture2D(uMap, vUv + duv * 2.4, 7.0).a;

    // 3) TEXTURA INTERIOR: densidad turbulenta + vetas verticales que suben.
    float dens = fbm(vec3(p.x * 4.0 + warp.x * 1.5, p.y * 2.0 - t * 0.32 + warp.y * 1.5, t * 0.12)) * 0.5 + 0.5;
    float streak = pow(ridge(vec3(p.x * 4.0 + warp.x * 2.0, p.y * 1.4 - t * 0.28, t * 0.1)), 5.0);
    // Mucho contraste: zonas casi transparentes junto a vetas densas → volumen.
    float inner = mix(0.18, 1.05, smoothstep(0.2, 0.85, dens)) + streak * 0.55;

    // 4) VOLUTAS: hilos finos que se enroscan, solo alrededor del texto.
    //    Frecuencia baja y potencia moderada → cintas anchas y suaves, no rayos.
    vec3 tp = vec3(p * vec2(1.1, 1.5) + warp * 1.3, t * 0.08);
    tp.y -= t * 0.14;
    float tend = pow(ridge(tp), 5.0) * 0.75 + pow(ridge(tp * 1.9 + 3.0), 7.0) * 0.4;
    // A parches (no un halo uniforme) y más débiles dentro de las letras.
    tend *= smoothstep(0.35, 0.75, warp.y * 0.5 + 0.5 + 0.2);
    tend *= smoothstep(0.005, 0.16, near) * (1.0 - 0.6 * smoothstep(0.5, 0.95, core));

    // 5) APARICIÓN / SALIDA por parches de ruido (reutiliza el flujo).
    float n = clamp(warp.x * 0.5 + 0.5, 0.0, 1.0);
    float rIn = uReveal * 1.25 - 0.12;
    float mIn = clamp((rIn - n) / 0.14, 0.0, 1.0);
    float v = n * 0.65 + (1.0 - vUv.y) * 0.35;
    float mOut = 1.0 - clamp((uExit * 1.3 - v) / 0.12, 0.0, 1.0);
    // Las volutas llegan antes que las letras y se van con ellas.
    float tMask = smoothstep(0.0, 0.45, uReveal) * (1.0 - smoothstep(0.2, 0.9, uExit));

    float body = core * inner * 0.9;
    float density = (body + soft * uGlow * (0.5 + 0.7 * dens)) * mIn * mOut + tend * uTendril * tMask;
    if (density < 0.004) discard;

    // 6) COLOR: zonas finas = marca profunda; densas = marca luminosa casi blanca.
    vec3 deep = uColor * 0.5;
    vec3 col = mix(deep, uColor, smoothstep(0.05, 0.55, density));
    col = mix(col, mix(uColor, vec3(1.0), 0.6), smoothstep(0.75, 1.35, body) * uHot);
    // Antes de condensarse es humo gris; se tiñe de marca al formarse.
    col = mix(uSmoke, col, smoothstep(0.15, 0.7, uReveal));
    gl_FragColor = vec4(col, clamp(density, 0.0, 1.0));
  }
`;

const puffVertex = /* glsl */ `
  attribute vec4 aRand;
  attribute float aStart;
  uniform float uExit;
  uniform float uPxScale;
  uniform float uScale;
  varying float vAlpha;
  varying float vAge;
  varying float vSpin;

  void main() {
    // Cada partícula se suelta cuando el frente de disolución llega a su letra.
    float age = (uExit * 1.3 - aStart) / 0.55;
    vAge = clamp(age, 0.0, 1.0);
    if (age <= 0.0 || age >= 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    float g = 1.0 - pow(1.0 - age, 2.0);
    vec3 p = position;
    // Sube, se abre de lado y deriva con el "viento".
    p.x += ((aRand.x - 0.5) * 0.12 + 0.05) * g;
    p.y += (0.05 + aRand.y * 0.12) * g;
    p.z += (aRand.z - 0.5) * 0.08 * g;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = (0.008 + aRand.w * 0.009) * (1.0 + g * 2.6) * uScale;
    gl_PointSize = size * uPxScale / -mv.z;
    vAlpha = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.25, 1.0, age)) * 0.6;
    vSpin = aRand.w * 6.2832 + age * 2.0;
  }
`;

const puffFragment = /* glsl */ `
  uniform sampler2D uPuff;
  uniform vec3 uColor;
  uniform vec3 uSmoke;
  varying float vAlpha;
  varying float vAge;
  varying float vSpin;

  void main() {
    // Rota la textura del puff para que no se vean todos iguales.
    vec2 c = gl_PointCoord - 0.5;
    float cs = cos(vSpin), sn = sin(vSpin);
    vec2 uv = mat2(cs, -sn, sn, cs) * c + 0.5;
    vec4 tex = texture2D(uPuff, uv);
    float a = tex.a * vAlpha;
    if (a < 0.003) discard;
    // Nace con el color de marca y se enfría a humo gris.
    vec3 col = mix(uColor, uSmoke, smoothstep(0.05, 0.6, vAge)) * mix(0.75, 1.0, tex.r);
    gl_FragColor = vec4(col, a);
  }
`;

/** Parte la frase en 2 líneas por el espacio más cercano al centro. */
function splitLines(text: string, lines: 1 | 2) {
  if (lines === 1) return [text];
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  }
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}

/**
 * Dibuja la frase en un canvas y muestrea puntos dentro de las letras.
 * Devuelve la textura, el aspecto del plano y la geometría de partículas.
 */
function buildText(phrase: string, fontFamily: string, lines: 1 | 2, particleCount: number) {
  const W = 2048;
  // Margen vertical extra: las volutas de humo necesitan sitio alrededor.
  const H = lines === 1 ? 768 : 1280;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const rows = splitLines(phrase, lines);

  // Tamaño de fuente: el mayor que quepa con margen (deja sitio al halo).
  let fontSize = lines === 1 ? 210 : 230;
  const font = (s: number) => `700 ${s}px ${fontFamily}`;
  ctx.font = font(fontSize);
  const widest = Math.max(...rows.map((r) => ctx.measureText(r).width));
  fontSize = Math.min(fontSize, Math.floor(fontSize * ((W * 0.84) / widest)));
  ctx.font = font(fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  const lineH = fontSize * 1.15;
  rows.forEach((r, i) => ctx.fillText(r, W / 2, H / 2 + (i - (rows.length - 1) / 2) * lineH));

  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;

  // Partículas: probamos píxeles pseudo-aleatorios y nos quedamos con los que
  // caen dentro de una letra. Posición en el espacio del plano (ancho = 1).
  const aspect = W / H;
  const data = ctx.getImageData(0, 0, W, H).data;
  const pos: number[] = [];
  const rand: number[] = [];
  const start: number[] = [];
  for (let k = 0, tries = 0; k < particleCount && tries < particleCount * 60; tries++) {
    const x = Math.floor(hash(tries, 21) * W);
    const y = Math.floor(hash(tries, 22) * H);
    if (data[(y * W + x) * 4 + 3] < 140) continue;
    const u = x / W;
    const v = 1 - y / H;
    pos.push(u - 0.5, (v - 0.5) / aspect, 0);
    rand.push(hash(k, 23), hash(k, 24), hash(k, 25), hash(k, 26));
    // Mismo orden que la máscara del shader: primero arriba, con variación.
    start.push(hash(k, 27) * 0.65 + (1 - v) * 0.35);
    k++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("aRand", new THREE.Float32BufferAttribute(rand, 4));
  geometry.setAttribute("aStart", new THREE.Float32BufferAttribute(start, 1));
  return { texture, aspect, geometry };
}

/** Lee el color de marca del token CSS (así cambia si cambias el token). */
function readBrand() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim();
  return v || "#d946ef";
}

export default function SmokeText({ phrase, quality }: { phrase: string; quality: "high" | "low" }) {
  const group = useRef<THREE.Group>(null);
  const plane = useRef<THREE.Mesh>(null);
  const points = useRef<THREE.Points>(null);
  const size = useThree((s) => s.size);
  const isDark = useIsDark();
  const lines: 1 | 2 = size.width / size.height < 0.9 ? 2 : 1;

  // Espera a que la fuente web esté lista: si no, el canvas usaría una genérica.
  const [fontFamily, setFontFamily] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const family = getComputedStyle(document.body).fontFamily || "monospace";
    document.fonts
      .load(`700 100px ${family}`)
      .catch(() => undefined)
      .then(() => alive && setFontFamily(family));
    return () => {
      alive = false;
    };
  }, []);

  const built = useMemo(
    () => (fontFamily ? buildText(phrase, fontFamily, lines, PARTICLES[quality]) : null),
    [phrase, fontFamily, lines, quality],
  );
  useEffect(() => () => {
    built?.texture.dispose();
    built?.geometry.dispose();
  }, [built]);

  const puff = useMemo(() => makePuffTexture(128), []);
  const textUniforms = useMemo(
    () => ({
      uMap: { value: null as THREE.Texture | null },
      uReveal: { value: 0 },
      uExit: { value: 0 },
      uTime: { value: 0 },
      uAspect: { value: 4 },
      uColor: { value: new THREE.Color() },
      uSmoke: { value: new THREE.Color() },
      uGlow: { value: 0.5 },
      uHot: { value: 1 },
      uTendril: { value: 0.6 },
    }),
    [],
  );
  const puffUniforms = useMemo(
    () => ({
      uExit: { value: 0 },
      uPxScale: { value: 1 },
      uScale: { value: 1 },
      uPuff: { value: puff },
      uColor: { value: new THREE.Color() },
      uSmoke: { value: new THREE.Color() },
    }),
    [puff],
  );

  // Color de marca desde el token CSS (se lee una vez por montaje).
  const brand = useMemo(() => readBrand(), []);

  useFrame(({ camera, clock, gl }) => {
    const g = group.current;
    const tm = plane.current?.material as THREE.ShaderMaterial | undefined;
    const pm = points.current?.material as THREE.ShaderMaterial | undefined;
    if (!g || !built || !tm || !pm) return;
    const tu = tm.uniforms;
    const pu = pm.uniforms;
    const p = scroll.current;
    const k = range(p, TIMELINE.phrase);
    g.visible = k > 0 && k < 1;
    if (!g.visible) return;

    // Seguir a la cámara: misma posición/orientación, frase a DISTANCE delante.
    const cam = camera as THREE.PerspectiveCamera;
    g.position.copy(cam.position);
    g.quaternion.copy(cam.quaternion);

    // Tamaño del plano a partir del frustum visible a esa distancia.
    const visH = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const visW = visH * cam.aspect;
    const width = Math.min(visW * (lines === 1 ? 0.8 : 0.9), visH * 2.6);
    const height = width / built.aspect;
    // Debajo del centro: sobre la estela de humo, sin tapar el cohete.
    const yOff = -visH * 0.22;
    plane.current?.scale.set(width, height, 1);
    plane.current?.position.set(0, yOff, -DISTANCE);
    points.current?.scale.set(width, width, width);
    points.current?.position.set(0, yOff, -DISTANCE);

    const reveal = range(k, [0, 0.38]);
    const exit = range(k, [0.66, 1]);
    // Colores: marca + humo según el tema (en modo claro, halo más bajo:
    // sobre blanco se vería sucio).
    tu.uColor.value.set(brand);
    pu.uColor.value.set(brand);
    tu.uSmoke.value.set(isDark ? "#c9ccd4" : "#8a8f9a");
    pu.uSmoke.value.copy(tu.uSmoke.value);
    tu.uGlow.value = isDark ? 0.5 : 0.18;
    tu.uHot.value = isDark ? 1 : 0.25;
    tu.uTendril.value = isDark ? 0.7 : 0.32;
    tu.uMap.value = built.texture;
    tu.uAspect.value = built.aspect;
    tu.uReveal.value = env.reducedMotion ? Math.min(1, reveal * 1.5) : reveal;
    tu.uExit.value = exit;
    tu.uTime.value = env.reducedMotion ? 0 : clock.elapsedTime;

    pu.uExit.value = exit;
    pu.uScale.value = width;
    pu.uPxScale.value = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    if (points.current) points.current.visible = !env.reducedMotion && exit > 0;
  });

  if (!built) return null;
  return (
    <group ref={group} visible={false}>
      {/* Encima de humo (2) y llamas (3-4): la frase debe leerse completa. */}
      <mesh ref={plane} renderOrder={5} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          vertexShader={textVertex}
          fragmentShader={textFragment}
          uniforms={textUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
      <points ref={points} geometry={built.geometry} renderOrder={6} frustumCulled={false} visible={false}>
        <shaderMaterial
          vertexShader={puffVertex}
          fragmentShader={puffFragment}
          uniforms={puffUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
        />
      </points>
    </group>
  );
}
