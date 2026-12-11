"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { useThree } from "@react-three/fiber";

/**
 * Calidad adaptativa: drei mide los FPS. Si el equipo no llega, bajamos la
 * resolución del lienzo a 1× (el coste del humo y las llamas es por píxel);
 * si vuelve a ir sobrado, recuperamos la nitidez. flipflops limita los
 * cambios de ida y vuelta; tras ellos se queda en 1× (onFallback).
 */
export default function AdaptiveQuality() {
  const setDpr = useThree((s) => s.setDpr);
  const initialDpr = useThree((s) => s.viewport.initialDpr);
  const max = Math.min(initialDpr, 1.75);
  return (
    <PerformanceMonitor
      flipflops={3}
      onDecline={() => setDpr(1)}
      onIncline={() => setDpr(max)}
      onFallback={() => setDpr(1)}
    />
  );
}
