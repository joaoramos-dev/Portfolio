import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { BakeShadows } from '@react-three/drei'

/**
 * Bakes the key light's shadow map once, then stops re-rendering it every frame. Nothing that
 * casts a shadow moves after load (the boot sequence only changes light intensity and the
 * visibility of non-casting overlays), so the map stays valid.
 * Requests one extra frame so the bake also happens under frameloop="demand" (reduced
 * motion), where flipping gl.shadowMap.needsUpdate alone would not schedule a render.
 */
export default function StaticShadowBake() {
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    invalidate()
  }, [invalidate])
  return <BakeShadows />
}
