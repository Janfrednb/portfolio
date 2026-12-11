import * as THREE from "three";
import { LAPTOP } from "./laptopSpec";

/* ──────────────────────────────────────────────────────────────
 * POSES DE CÁMARA DEL PORTÁTIL (compartidas por la intro y el final)
 * ────────────────────────────────────────────────────────────── */

const _q = new THREE.Quaternion();
const _n = new THREE.Vector3();
const DIR_B = new THREE.Vector3(0, 0.42, 1).normalize();
const SCREEN_ASPECT = LAPTOP.screen.w / LAPTOP.screen.h;

/**
 * Plano de 3/4 del portátil. La distancia crece en pantallas estrechas
 * para que el portátil quepa a lo ancho.
 */
export function laptopPose(cam: THREE.PerspectiveCamera, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const dist = Math.max(6.2, (LAPTOP.w * 1.25) / (2 * tanHalf * cam.aspect));
  outLook.copy(LAPTOP.position).y += 0.95;
  outPos.copy(outLook).addScaledVector(DIR_B, dist);
}

/**
 * Cámara frente a la pantalla, a la distancia justa para que la pantalla 3D
 * CUBRA el área interior del marco del MacBook (viewport menos el bisel).
 *
 * Con un FOV vertical `fov`, a distancia d la cámara ve una altura
 *   H(d) = 2 · d · tan(fov/2)     y una anchura   W(d) = H(d) · aspect.
 * El interior del marco es una fracción del viewport: fy = (vh − 2b)/vh en
 * alto y fx = (vw − 2b)/vw en ancho. La pantalla (w × h) ocupa justo ese
 * interior a lo alto cuando  h = fy · H(d)  →  d = h / (2·tan(fov/2)·fy)
 * y a lo ancho cuando        w = fx · W(d)  →  d = w / (2·tan(fov/2)·aspect·fx).
 * Tomamos la MENOR: la pantalla cubre el interior (como object-fit: cover) y
 * en ese eje su bisel 3D cae justo donde se dibujará el bisel del marco DOM.
 */
export function screenFillPose(
  screen: THREE.Object3D,
  cam: THREE.PerspectiveCamera,
  viewport: { width: number; height: number },
  bezel: number,
  outPos: THREE.Vector3,
  outLook: THREE.Vector3,
) {
  screen.updateWorldMatrix(true, false);
  screen.getWorldPosition(outLook);
  _n.set(0, 0, 1).applyQuaternion(screen.getWorldQuaternion(_q));
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const fx = (viewport.width - 2 * bezel) / viewport.width;
  const fy = (viewport.height - 2 * bezel) / viewport.height;
  const { w, h } = LAPTOP.screen;
  const d = Math.min(h / (2 * tanHalf * fy), w / (2 * tanHalf * cam.aspect * fx));
  outPos.copy(outLook).addScaledVector(_n, d);
}

/**
 * Tamaño en px del DOM que va en la pantalla, para que en la pose final
 * (screenFillPose) quede a escala 1:1 con el viewport real.
 *  - La pantalla cubre el interior del marco (innerW × innerH) en un eje y
 *    sobresale en el otro → el DOM mide max(innerW, innerH·aspect) de ancho.
 *  - `region` = dónde cae el viewport real dentro de ese DOM (centrado y
 *    desplazado por el bisel): ahí se pinta la página, en el mismo sitio en
 *    que la verás después en el navegador.
 */
export function screenPixels(vw: number, vh: number, bezel: number) {
  const innerW = vw - 2 * bezel;
  const innerH = vh - 2 * bezel;
  const width = Math.max(innerW, innerH * SCREEN_ASPECT);
  const height = width / SCREEN_ASPECT;
  return {
    width,
    height,
    /** 1px = distanceFactor / 400 unidades (convención de drei <Html transform>). */
    distanceFactor: (LAPTOP.screen.w * 400) / width,
    region: { left: (width - innerW) / 2 - bezel, top: (height - innerH) / 2 - bezel, width: vw, height: vh },
  };
}
