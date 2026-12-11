"use client";

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import Shuttle from "./Shuttle";
import SceneLights from "./Lighting";
import AdaptiveQuality from "./AdaptiveQuality";
import Flames from "./Flames";
import LaunchGlow from "./LaunchGlow";
import Smoke from "./Smoke";
import SmokeText from "./SmokeText";
import Laptop from "./Laptop";
import { IntroScreen } from "./ScreenPreview";
import { laptopPose, screenFillPose, screenPixels } from "./cameraMath";
import type { Lang, Translations } from "../i18n";
import MorphParticles from "./MorphParticles";
import {
  CONFIG,
  TIMELINE,
  clamp01,
  ease,
  env,
  fadeObject,
  ignitionSRB,
  ignitionSSME,
  intro,
  range,
  rocketRoll,
  rocketY,
  scroll,
  shakeAmount,
  shakeOffset,
  stepScroll,
  engineCut,
  frameBezel,
} from "./progress";

/* Suaviza el progreso. Es el PRIMER hijo, así su useFrame corre antes que los demás. */
function ProgressDriver() {
  useFrame((_, dt) => stepScroll(dt));
  return null;
}

/* Vive dentro del mismo <Suspense> que el modelo: su primer frame ocurre
 * justo cuando el modelo ya está listo → ahí arranca la animación de entrada. */
function IntroClock() {
  useFrame(({ clock }) => {
    if (intro.startedAt < 0) intro.startedAt = clock.elapsedTime;
  });
  return null;
}

/* ──────────────────────────────────────────────────────────────
 * ILUMINACIÓN
 * - Environment con Lightformers: un "HDR" generado en local (cubemap),
 *   sin descargar nada. Solo afecta reflejos/iluminación, NO el fondo.
 * - Luz principal fría (luna/espacio) + rebote cálido desde la base.
 * ────────────────────────────────────────────────────────────── */
function Lighting() {
  const baseLight = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    // Parpadea con la llama e ilumina desde abajo el cohete y el humo.
    const l = baseLight.current;
    if (!l) return;
    const p = scroll.current;
    const t = clock.elapsedTime;
    const ign = Math.max(ignitionSRB(p), ignitionSSME(p) * 0.4);
    const flicker = env.reducedMotion ? 1 : 0.85 + Math.sin(t * 31) * 0.08 + Math.sin(t * 17.3) * 0.07;
    // Tras el despegue ya no hay motores: se apaga para no teñir el portátil.
    l.intensity = (1.5 * engineCut(p) + ign * 40) * flicker;
    l.position.y = rocketY(p) - 0.2;
  });

  return (
    <>
      <SceneLights />
      {/* Cálida en la base: luego parpadeará con la llama */}
      <pointLight ref={baseLight} position={[0, -0.2, 0.6]} color="#ff8a3d" intensity={0} distance={7} decay={2} />
    </>
  );
}

/* Plataforma móvil de lanzamiento + torre, sobria, en grises metálicos. */
function LaunchPad() {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    // Cuando el cohete ya está alto no hace falta dibujarla.
    if (group.current) group.current.visible = rocketY(scroll.current) < 25;
  });
  const steel = <meshStandardMaterial color="#5c5f66" metalness={0.7} roughness={0.5} />;
  const dark = <meshStandardMaterial color="#26272b" metalness={0.5} roughness={0.7} />;
  return (
    <group ref={group}>
      {/* Plataforma (Mobile Launcher Platform) */}
      <mesh position={[0, -0.2, 0.15]}>
        <boxGeometry args={[2.4, 0.4, 2.1]} />
        {dark}
      </mesh>
      {/* Huecos de escape bajo los motores */}
      {/* Huecos de escape: bajo cada SRB (x = ±0,45) y bajo los motores del orbitador */}
      {[
        [-0.45, 0, 0.3, 0.3],
        [0.45, 0, 0.3, 0.3],
        [0, 0.7, 0.42, 0.34],
      ].map(([x, z, w, d]) => (
        <mesh key={`${x}${z}`} position={[x, 0.003, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color="#030304" />
        </mesh>
      ))}
      {/* Pedestales */}
      {[-1.0, 1.0].map((x) =>
        [-0.75, 1.05].map((z) => (
          <mesh key={`${x}${z}`} position={[x, -0.8, z]}>
            <boxGeometry args={[0.25, 0.8, 0.25]} />
            {dark}
          </mesh>
        )),
      )}
      {/* Torre de servicio */}
      <group position={[-1.25, 0, -1.0]}>
        {[
          [-0.22, -0.22],
          [0.22, -0.22],
          [-0.22, 0.22],
          [0.22, 0.22],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 2.6, z]}>
            <boxGeometry args={[0.05, 5.2, 0.05]} />
            {steel}
          </mesh>
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[0, 0.3 + i * 0.42, 0.22]} rotation-z={i % 2 ? 0.75 : -0.75}>
            <boxGeometry args={[0.6, 0.025, 0.025]} />
            {steel}
          </mesh>
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[0, 0.3 + i * 0.42, 0]}>
            <boxGeometry args={[0.5, 0.03, 0.5]} />
            {dark}
          </mesh>
        ))}
        {/* Brazo de acceso */}
        <mesh position={[0.7, 3.4, 0.55]}>
          <boxGeometry args={[1.0, 0.12, 0.14]} />
          {dark}
        </mesh>
        {/* Luz de señalización */}
        <mesh position={[0, 5.25, 0]}>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/* ──────────────────────────────────────────────────────────────
 * CÁMARA
 *   0) entrada: al cargar, se acerca desde lejos (tiempo, no scroll)
 *   A) sigue al cohete con retraso (scroll)
 *   B) plano de 3/4 del portátil durante el morph
 *   C) zoom hasta que la pantalla llena el viewport
 * ────────────────────────────────────────────────────────────── */
function CameraRig({ screenRef }: { screenRef: React.RefObject<THREE.Mesh | null> }) {
  const size = useThree((s) => s.size);
  const v = useMemo(
    () => ({
      start: new THREE.Vector3(15, 0.6, 9),
      startLook: new THREE.Vector3(0, 1.4, 0),
      posA: new THREE.Vector3(),
      lookA: new THREE.Vector3(),
      posB: new THREE.Vector3(),
      lookB: new THREE.Vector3(),
      posC: new THREE.Vector3(),
      lookC: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
    }),
    [],
  );

  useFrame(({ camera, clock }) => {
    const p = scroll.current;

    // A) Seguir al cohete.
    //  - Al principio la cámara se queda ABAJO (sube al 35% de la velocidad del
    //    cohete) → lo vemos elevarse sobre nosotros.
    //  - Después va con un retraso fijo (cameraMaxGap) → nunca lo pierde.
    //  - La mirada sí apunta al cohete: la cámara se inclina hacia arriba.
    //  Todo es función de p (sin estado) → scroll atrás = mismo plano exacto.
    const rocket = rocketY(p);
    const climb = range(p, TIMELINE.liftoff);
    const lagged = rocketY(Math.max(0, p - CONFIG.cameraLag));
    const y = Math.max(Math.min(rocket * 0.35, lagged), rocket - CONFIG.cameraMaxGap * (1 + climb));
    // Se aleja un poco al subir para que quepa la estela.
    const back = ease.inOutSine(climb) * 2.2;
    // Vibración de cámara (más suave que la del cohete).
    const shake = shakeAmount(p) * 0.03;
    const t = clock.elapsedTime;
    const sx = shake && shakeOffset(t, 1) * shake;
    const sy = shake && shakeOffset(t, 2) * shake;
    v.posA.set(7.2 + back + sx, y + 2.3 - climb * 1.2 + sy, 5.2 + back * 0.7);
    // La mirada también se retrasa un poco: al acelerar, el cohete "se escapa"
    // hacia arriba del encuadre → sensación de velocidad.
    const lookY = THREE.MathUtils.lerp(rocket + 1.45, (rocket + y) / 2 + 1.6, ease.inOutSine(climb));
    v.lookA.set(0, lookY + sy * 0.6, 0.3);

    // B) Plano de 3/4 del portátil (durante el morph).
    const cam = camera as THREE.PerspectiveCamera;
    laptopPose(cam, v.posB, v.lookB);
    const toB = ease.inOutCubic(range(p, [TIMELINE.morph[0] - 0.02, TIMELINE.morph[1] - 0.01]));
    if (toB > 0) {
      v.posA.lerp(v.posB, toB);
      v.lookA.lerp(v.lookB, toB);
    }

    // C) Zoom hasta que la pantalla 3D ocupa EXACTAMENTE el interior del marco
    //    del MacBook (el viewport menos el bisel). Ahí el marco DOM se arma
    //    encima y la página real releva al 3D (ver MacFrame y screenFillPose).
    const screen = screenRef.current;
    if (screen && p > TIMELINE.zoom[0]) {
      const zoom = ease.inOutCubic(range(p, TIMELINE.zoom));
      screenFillPose(screen, cam, size, frameBezel(size.width), v.posC, v.lookC);
      v.posA.lerp(v.posC, zoom);
      // La mirada se centra en la pantalla antes que la posición → la página
      // queda centrada en el encuadre durante todo el acercamiento.
      v.lookA.lerp(v.lookC, Math.min(1, zoom / 0.5));
    }

    // 0) Entrada al cargar.
    let introT = 0; // 0 mientras carga: la cámara espera en la pose inicial
    if (intro.startedAt >= 0) {
      introT = env.reducedMotion ? 1 : clamp01((clock.elapsedTime - intro.startedAt) / CONFIG.introDuration);
    }
    const e = ease.outCubic(introT);
    v.pos.lerpVectors(v.start, v.posA, e);
    v.look.lerpVectors(v.startLook, v.lookA, e);

    camera.position.copy(v.pos);
    camera.lookAt(v.look);
  });
  return null;
}

/* El transbordador y sus llamas suben, giran y vibran juntos con el progreso.
 * Al empezar el morph se desvanece: sus partículas toman el relevo. */
function ShuttleRig({ rig }: { rig: React.RefObject<THREE.Group | null> }) {
  useFrame(({ clock }) => {
    const g = rig.current;
    if (!g) return;
    const p = scroll.current;
    const t = clock.elapsedTime;
    const shake = shakeAmount(p) * 0.008;
    g.position.set(shakeOffset(t, 7) * shake, rocketY(p), shakeOffset(t, 9) * shake);
    g.rotation.set(0, rocketRoll(p), 0);
    const m0 = TIMELINE.morph[0];
    fadeObject(g, env.reducedMotion ? 1 - range(p, TIMELINE.morph) : 1 - range(p, [m0 + 0.004, m0 + 0.035]));
  });
  return (
    <group ref={rig}>
      <Shuttle />
      <Flames />
    </group>
  );
}

function SceneContents({ t, lang }: { t: Translations; lang: Lang }) {
  const rig = useRef<THREE.Group>(null);
  const screen = useRef<THREE.Mesh>(null);
  // DOM de la pantalla dimensionado para quedar 1:1 con el viewport al final del zoom.
  const size = useThree((s) => s.size);
  const px = useMemo(() => screenPixels(size.width, size.height, frameBezel(size.width)), [size.width, size.height]);
  return (
    <>
      <ProgressDriver />
      <CameraRig screenRef={screen} />
      <Lighting />
      <LaunchPad />
      <Suspense fallback={null}>
        <ShuttleRig rig={rig} />
        <IntroClock />
      </Suspense>
      <LaunchGlow />
      <Smoke quality={env.isMobile ? "low" : "high"} />
      {/* Después de CameraRig: lee la cámara ya actualizada en este frame */}
      <SmokeText phrase={t.intro.phrase} quality={env.isMobile ? "low" : "high"} />
      <MorphParticles rig={rig} count={env.isMobile ? CONFIG.particles.mobile : CONFIG.particles.desktop} />
      <Laptop ref={screen} distanceFactor={px.distanceFactor} screenContent={<IntroScreen px={px} lang={lang} />} />
    </>
  );
}

/**
 * El Canvas completo. Se importa con next/dynamic({ ssr: false }) desde RocketIntro.
 * alpha: true y SIN scene.background → se ve tu fondo de espacio de siempre.
 */
export default function SceneCanvas({ active, t, lang }: { active: boolean; t: Translations; lang: Lang }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 40, near: 0.1, far: 300, position: [9, 0.4, 15] }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ background: "transparent" }}
    >
      <AdaptiveQuality />
      <SceneContents t={t} lang={lang} />
    </Canvas>
  );
}
