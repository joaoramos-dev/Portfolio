import { useCallback, useState } from 'react'
import { DPR_STEP, LITE_DPR, MAX_DPR, MIN_DPR } from '../config/scene.js'

/**
 * Adaptive resolution driven by drei's <PerformanceMonitor>: full quality where the GPU keeps
 * up, a lower pixel ratio (and cheaper smoke, via lowQuality) only where it cannot.
 * lite: WebGL runs in software; the resolution is pinned to LITE_DPR and never adapts.
 */
export function useAdaptiveDpr(lite = false) {
  const [dpr, setDpr] = useState(lite ? LITE_DPR : MAX_DPR)
  const lowerQuality = useCallback(() => setDpr((value) => Math.max(MIN_DPR, value - DPR_STEP)), [])
  const raiseQuality = useCallback(() => setDpr((value) => Math.min(MAX_DPR, value + DPR_STEP)), [])
  // Once the monitor falls back, stop changing resolution (which would resize the canvas and
  // rebuild the EffectComposer buffers mid-session) and just clamp to the safe floor.
  const settleQuality = useCallback(() => setDpr((value) => Math.max(MIN_DPR, value)), [])
  return { dpr, lite, lowQuality: lite || dpr < MAX_DPR, lowerQuality, raiseQuality, settleQuality }
}
