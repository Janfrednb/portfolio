import * as THREE from "three";
import { CONFIG } from "./progress";

/* ──────────────────────────────────────────────────────────────
 * PORTÁTIL ESTILO MACBOOK PRO (procedural, sin logo)
 * Proporciones de un 14": 31,3 × 22,1 cm → 3,2 × 2,26 unidades.
 * Origen = centro de la cara inferior de la base.
 * ────────────────────────────────────────────────────────────── */
export const LAPTOP = {
  w: 3.2,
  d: 2.26,
  baseT: 0.1,
  lidT: 0.045,
  /** Radio de las esquinas vistas desde arriba. */
  corner: 0.14,
  /** Área visible de la pantalla (16:10 aprox.). */
  screen: { w: 3.08, h: 2.0 },
  /** La pantalla queda más cerca del borde superior (bisel inferior mayor). */
  screenOffset: 0.06,
  /** ~110° abierto del todo. */
  openAngle: 1.92,
  /** En el mundo: donde terminó el transbordador. */
  position: new THREE.Vector3(0, CONFIG.rocketAltitude + 1.6, 0),
  rotationY: -0.38,
} as const;
