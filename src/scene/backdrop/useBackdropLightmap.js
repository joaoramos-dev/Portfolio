import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { ASSET_URLS } from '../../config/assets.js'
import { useSharedKTX2 } from '../../lib/ktx2/useSharedKTX2.js'
import { registerLightmap, unregisterLightmap } from '../../lib/lightmap/registry.js'
import { prepareLightmapTexture } from '../../lib/lightmap/texture.js'

/**
 * Applies the backdrop lightmap atlases to the given material refs. Wall and floor request
 * the same URLs, so they share one decoded texture. Missing atlases leave the materials unlit.
 */
export function useBackdropLightmap(materialRefs) {
  const gl = useThree((state) => state.gl)
  const lightmap = useSharedKTX2(ASSET_URLS.lightmaps.backdrop, { optional: true })
  const lampLightmap = useSharedKTX2(ASSET_URLS.lightmaps.backdropLamp, { optional: true })
  useLayoutEffect(() => {
    if (!lightmap || !lampLightmap) return undefined
    const texture = prepareLightmapTexture(lightmap, gl)
    const lampTexture = prepareLightmapTexture(lampLightmap, gl)
    const materials = materialRefs.map((ref) => ref.current)
    materials.forEach((material) => registerLightmap(material, texture, lampTexture, 'backdrop'))
    return () => materials.forEach(unregisterLightmap)
    // materialRefs is a new array each render, but the refs inside it are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightmap, lampLightmap, gl])
}
