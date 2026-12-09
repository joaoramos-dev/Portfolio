import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'

/**
 * Compiles every shader of the scene (compileAsync where supported) and calls onReady two
 * frames later, so the loading overlay only hides once the first frames render without
 * compile stalls. Re-runs when `models` (memoized) changes.
 */
export function useShaderWarmup(models, onReady) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let canceled = false
    let firstFrame = 0
    let secondFrame = 0
    const revealOnNextFrames = () => {
      if (canceled) return
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => {
          if (!canceled) onReady()
        })
      })
    }
    const warmup = typeof gl.compileAsync === 'function' ? gl.compileAsync(scene, camera) : Promise.resolve()
    warmup.then(revealOnNextFrames, revealOnNextFrames)
    return () => {
      canceled = true
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
    }
  }, [models, onReady, gl, scene, camera])
}
