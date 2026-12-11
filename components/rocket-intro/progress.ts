import type * as THREE from "three";

/* ──────────────────────────────────────────────────────────────
 * LÍNEA DE TIEMPO
 * Cada fase es un rango [inicio, fin] del progreso 0 → 1 de la sección.
 * Ajusta estos números para cambiar el ritmo de la animación.
 * ────────────────────────────────────────────────────────────── */
export type Span = readonly [number, number];

export const TIMELINE = {
  ignition: [0.04, 0.12], // motor se enciende, vibración, humo
  liftoff: [0.1, 0.42], // el cohete sube, cielo → espacio
  phrase: [0.12, 0.36], // "El cielo es el límite" en el humo
  morph: [0.42, 0.56], // cohete → partículas → portátil
  lid: [0.55, 0.66], // se abre la tapa
  zoom: [0.66, 0.95], // la cámara entra hasta que la pantalla = tu pantalla
  frame: [0.95, 0.985], // se arma el marco del MacBook alrededor del viewport
  reveal: [0.975, 1], // el lienzo 3D se funde con la página real
} as const satisfies Record<string, Span>;

/* ──────────────────────────────────────────────────────────────
 * MARCO DEL MACBOOK (DOM, fijo sobre el viewport)
 * Grosor del bisel negro en px. La cámara 3D termina el zoom dejando la
 * pantalla exactamente dentro de este bisel → el relevo 3D → DOM no se nota.
 * ────────────────────────────────────────────────────────────── */
export const FRAME = { bezel: 14, bezelMobile: 8, radius: 12, radiusMobile: 8 } as const;
export const frameBezel = (viewportWidth: number) => (viewportWidth < 768 ? FRAME.bezelMobile : FRAME.bezel);

/* ──────────────────────────────────────────────────────────────
 * CONFIGURACIÓN GENERAL
 * ────────────────────────────────────────────────────────────── */
export const CONFIG = {
  /** Alto de la sección. Más alto = la animación dura más scroll. */
  sectionHeightVh: 800,
  /** λ del damping exponencial. Más alto = sigue al scroll más rápido. */
  smoothing: 5,
  /** Cuántas unidades sube el transbordador durante el despegue. */
  rocketAltitude: 40,
  /** Retraso de la cámara respecto al cohete, en unidades de progreso… */
  cameraLag: 0.01,
  /** …limitado a esta distancia máxima (unidades 3D) para no perder el cohete. */
  cameraMaxGap: 1.3,
  /** Animación de entrada de cámara al terminar de cargar (segundos). */
  introDuration: 2.4,
  mobileBreakpoint: 768,
  particles: { desktop: 3000, mobile: 1200 },
  assets: {
    shuttle: "/models/shuttle.glb",
  },
} as const;

/* ──────────────────────────────────────────────────────────────
 * ESTADO DEL SCROLL (mutable, fuera de React)
 * `target` lo escribe el listener de scroll.
 * `current` lo suaviza useFrame → es el que leen todas las animaciones.
 * Al ser un objeto plano, cambiarlo no causa re-renders.
 * ────────────────────────────────────────────────────────────── */
export const scroll = {
  target: 0,
  current: 0,
};

/* ──────────────────────────────────────────────────────────────
 * FINAL DE PÁGINA (después de Contacto)
 * Sección propia con su propio progreso 0 → 1: la cámara se aleja de la
 * pantalla, se ve el portátil y la tapa se cierra.
 * ────────────────────────────────────────────────────────────── */
export const OUTRO = {
  sectionHeightVh: 260,
  hold: [0, 0.06], // el marco DOM se convierte en el portátil 3D
  dezoom: [0.06, 0.5], // la cámara se aleja
  close: [0.52, 0.82], // la tapa se cierra
  button: [0.85, 0.95], // aparece "Volver al despegue"
} as const satisfies Record<string, Span | number>;

export const outroScroll = {
  target: 0,
  current: 0,
};

export function stepOutroScroll(dt: number) {
  const next = damp(outroScroll.current, outroScroll.target, CONFIG.smoothing, Math.min(dt, 0.1));
  outroScroll.current = Math.abs(next - outroScroll.target) < 1e-5 ? outroScroll.target : next;
}

/** Preferencias del usuario detectadas al montar la sección. */
export const env = {
  reducedMotion: false,
  isMobile: false,
};

/** Segundos desde que terminaron de cargar los assets (anima la entrada de cámara). */
export const intro = {
  startedAt: -1, // reloj de three cuando empezó; -1 = aún cargando
};

/* ──────────────────────────────────────────────────────────────
 * HELPERS
 * ────────────────────────────────────────────────────────────── */
/** Pseudo-aleatorio determinista: mismo índice → mismo número (estable entre renders). */
export const hash = (i: number, seed = 0) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Progreso local de una fase: 0 antes de que empiece, 1 cuando termina. */
export function range(p: number, [a, b]: Span) {
  return clamp01((p - a) / (b - a));
}

export const ease = {
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
};

/**
 * Damping exponencial independiente del framerate:
 * en cada frame recorre la misma *fracción* de la distancia restante,
 * escalada por dt. A 30 o a 144 fps el resultado se ve igual.
 */
export function damp(current: number, target: number, lambda: number, dt: number) {
  return target + (current - target) * Math.exp(-lambda * dt);
}

/** Avanza `scroll.current` hacia `scroll.target`. Se llama una vez por frame. */
export function stepScroll(dt: number) {
  const next = damp(scroll.current, scroll.target, CONFIG.smoothing, Math.min(dt, 0.1));
  scroll.current = Math.abs(next - scroll.target) < 1e-5 ? scroll.target : next;
}

/**
 * Ignición en dos tiempos, como en un lanzamiento real: los 3 motores
 * principales (SSME) arrancan primero y los SRB al final de la ignición.
 */
export function ignitionSSME(p: number) {
  const [a, b] = TIMELINE.ignition;
  return range(p, [a, a + (b - a) * 0.55]) * engineCut(p);
}
export function ignitionSRB(p: number) {
  const [a, b] = TIMELINE.ignition;
  return range(p, [a + (b - a) * 0.6, b]) * engineCut(p);
}
/** Apagado de motores al empezar el morph (1 = encendidos, 0 = apagados). */
export function engineCut(p: number) {
  const m = TIMELINE.morph[0];
  return 1 - range(p, [m - 0.005, m + 0.025]);
}

/**
 * Curva de ascenso: y = t^LIFT_EXP. Derivada 0 al inicio (arranca casi parado,
 * como un cohete de 2000 t) y aceleración creciente después. Con 2,4 tarda
 * ~45% del despegue en superar la torre y luego "se dispara".
 * El shader del humo usa la MISMA fórmula (estela).
 */
export const LIFT_EXP = 2.4;

/** Altura del cohete para un progreso dado (función pura → se puede consultar en cualquier p). */
export function rocketY(p: number) {
  return Math.pow(range(p, TIMELINE.liftoff), LIFT_EXP) * CONFIG.rocketAltitude;
}

/** Progreso en el que el cohete alcanza una altura dada (inversa de rocketY). */
export function progressAtY(y: number) {
  const [a, b] = TIMELINE.liftoff;
  const t = Math.pow(clamp01(y / CONFIG.rocketAltitude), 1 / LIFT_EXP);
  return a + (b - a) * t;
}

/**
 * "Roll program": al despejar la torre el transbordador gira sobre su eje
 * vertical (ángulo en radianes, entre 3 y 14 unidades de altura).
 */
export function rocketRoll(p: number) {
  const y = rocketY(p);
  return -ease.inOutSine(clamp01((y - 3) / 11)) * 0.9;
}

/**
 * Vibración: suma de senos de frecuencias no múltiplos (parece aleatoria pero es
 * suave y barata). Amplitud máxima con la ignición, se calma al ganar altura.
 */
export function shakeAmount(p: number) {
  if (env.reducedMotion) return 0;
  const ign = Math.max(ignitionSRB(p), ignitionSSME(p) * 0.35);
  const calm = 1 - range(p, [TIMELINE.liftoff[0] + 0.08, TIMELINE.liftoff[1]]) * 0.85;
  return ign * calm;
}
export function shakeOffset(t: number, seed: number) {
  return Math.sin(t * 37.1 + seed) * 0.5 + Math.sin(t * 61.7 + seed * 2.3) * 0.3 + Math.sin(t * 23.3 + seed * 4.1) * 0.2;
}

/**
 * Funde un objeto 3D completo cambiando la opacidad de todos sus materiales.
 * Guarda la opacidad original la primera vez para poder volver a ella.
 * Se usa para los "fades simples" con prefers-reduced-motion.
 */
export function fadeObject(root: THREE.Object3D, opacity: number) {
  root.visible = opacity > 0.001;
  if (!root.visible) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m.userData.baseOpacity === undefined) {
        m.userData.baseOpacity = m.opacity;
        m.userData.baseTransparent = m.transparent;
      }
      const wantTransparent = m.userData.baseTransparent || opacity < 1;
      if (m.transparent !== wantTransparent) {
        m.transparent = wantTransparent;
        m.needsUpdate = true;
      }
      m.opacity = m.userData.baseOpacity * opacity;
    }
  });
}
