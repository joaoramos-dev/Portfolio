import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { ASSET_URLS } from '../../config/assets.js'
import { useSharedKTX2 } from '../../lib/ktx2/useSharedKTX2.js'
import { registerLightmap, unregisterLightmap } from '../../lib/lightmap/registry.js'
import { prepareLightmapTexture } from '../../lib/lightmap/texture.js'
import { materialsOf } from './materials.js'

/**
 * Applies the props lightmap atlases to every mesh of the given models that has lightmap
 * UVs: TEXCOORD_1 (uv1) normally; Table_Rough uses TEXCOORD_2 (uv2) because its TEXCOORD_1
 * is the wood UV. Runs in a layout effect so the materials already carry the lightmap when
 * the shader warm-up (useShaderWarmup) compiles them. `models` must be memoized.
 */
export function usePropsLightmap(models) {
  const gl = useThree((state) => state.gl)
  const lightmap = useSharedKTX2(ASSET_URLS.lightmaps.props, { optional: true })
  const lampLightmap = useSharedKTX2(ASSET_URLS.lightmaps.propsLamp, { optional: true })
  useLayoutEffect(() => {
    if (!lightmap || !lampLightmap) return undefined
    const primary = prepareLightmapTexture(lightmap, gl)
    const lamp = prepareLightmapTexture(lampLightmap, gl)
    const secondChannel = primary.clone()
    secondChannel.channel = 2
    const secondChannelLamp = lamp.clone()
    secondChannelLamp.channel = 2
    const applied = []
    for (const model of models) {
      model.traverse((node) => {
        if (!node.isMesh) return
        const channel = node.geometry.attributes.uv2 ? 2 : node.geometry.attributes.uv1 ? 1 : 0
        if (!channel) return
        for (const material of materialsOf(node)) {
          registerLightmap(material, channel === 2 ? secondChannel : primary, channel === 2 ? secondChannelLamp : lamp, 'props')
          applied.push(material)
        }
      })
    }
    return () => {
      applied.forEach(unregisterLightmap)
      secondChannel.dispose()
      secondChannelLamp.dispose()
    }
  }, [lightmap, lampLightmap, gl, models])
}
