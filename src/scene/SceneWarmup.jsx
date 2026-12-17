import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { WebGLRenderTarget } from 'three'

/** A frame this short (ms) no longer carries uploads or compiles. */
const SMOOTH_FRAME_MS = 40
const SMOOTH_FRAMES = 6
/** Reveal anyway after this long: a slow GPU may never reach SMOOTH_FRAME_MS. */
const MAX_SETTLE_MS = 2500

/**
 * Starts compiling every shader of the scene, including objects that are still hidden. three.js
 * builds a different program for the canvas than for a render target, and the EffectComposer
 * draws the scene into one, so the target is bound while the programs are created.
 */
function compileScene({ gl, scene, camera, toTarget }) {
  if (typeof gl.compileAsync !== 'function') return Promise.resolve()
  const target = toTarget ? new WebGLRenderTarget(1, 1) : null
  const previous = gl.getRenderTarget()
  gl.setRenderTarget(target)
  try {
    return gl.compileAsync(scene, camera)
  } finally {
    gl.setRenderTarget(previous)
    target?.dispose()
  }
}

/**
 * Mounted once every part of the scene has loaded: compiles the shaders, then draws behind the
 * curtain (LoadingOverlay) until the frames run smoothly, and calls onReady. Nothing is left to
 * load, upload or compile in view. Renders nothing.
 */
export default function SceneWarmup({ lite, onReady }) {
  const { gl, scene, camera, invalidate } = useThree()
  useEffect(() => {
    let canceled = false
    let frame = 0
    const settle = () => {
      if (canceled) return
      const startedAt = performance.now()
      let last = startedAt
      let smooth = 0
      let drawn = 0
      const tick = (now) => {
        drawn += 1
        smooth = now - last <= SMOOTH_FRAME_MS ? smooth + 1 : 0
        last = now
        // Software rendering never gets smooth: two drawn frames are enough there.
        if (smooth >= SMOOTH_FRAMES || now - startedAt > MAX_SETTLE_MS || (lite && drawn > 2)) {
          onReady()
          return
        }
        invalidate()
        frame = requestAnimationFrame(tick)
      }
      invalidate()
      frame = requestAnimationFrame(tick)
    }
    compileScene({ gl, scene, camera, toTarget: !lite }).then(settle, settle)
    return () => {
      canceled = true
      cancelAnimationFrame(frame)
    }
  }, [gl, scene, camera, invalidate, lite, onReady])
  return null
}
