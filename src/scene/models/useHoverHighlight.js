import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useScene } from '../SceneContext.js'
import { materialsOf } from './materials.js'

const HIGHLIGHT_COLOR = '#c2a66d'
const HIGHLIGHT_INTENSITY = 0.28

/**
 * Warm emissive glow on the hovered focus object. `targets` maps a focus name to an object
 * or an array of objects; their emissive state is restored when the hover ends.
 */
export function useHoverHighlight(targets) {
  const { hovered } = useScene()
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    if (!hovered) return undefined
    const target = targets[hovered]
    const roots = Array.isArray(target) ? target : [target]
    const previous = []
    roots.forEach((root) =>
      root?.traverse((node) => {
        if (!node.isMesh) return
        materialsOf(node).forEach((material) => {
          if (!material.emissive) return
          previous.push({ material, color: material.emissive.clone(), intensity: material.emissiveIntensity })
          material.emissive.set(HIGHLIGHT_COLOR)
          material.emissiveIntensity = HIGHLIGHT_INTENSITY
        })
      }),
    )
    // Plain material mutations do not schedule a frame under frameloop="demand".
    invalidate()
    return () => {
      previous.forEach(({ material, color, intensity }) => {
        material.emissive.copy(color)
        material.emissiveIntensity = intensity
      })
      invalidate()
    }
  }, [hovered, targets, invalidate])
}
