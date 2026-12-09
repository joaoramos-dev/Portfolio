import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { NoColorSpace, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector2 } from 'three'
import { ASSET_URLS } from '../../config/assets.js'
import backdropLightmapUv1 from '../../data/backdropLightmapUv1.json'
import { useSharedKTX2 } from '../../lib/ktx2/useSharedKTX2.js'
import { withLightmapUv } from '../../lib/lightmap/texture.js'
import { useBackdropLightmap } from './useBackdropLightmap.js'

const TILE_REPEAT = 6

/** Wooden floor plane. The KTX2 sources are pre-flipped to match the old flipY textures. */
export default function Floor({ onLoaded }) {
  const { albedo: albedoUrl, roughness: roughnessUrl, normal: normalUrl } = ASSET_URLS.floorTextures
  const [albedo, roughnessMap, normalMap] = useSharedKTX2([albedoUrl, roughnessUrl, normalUrl])
  const invalidate = useThree((state) => state.invalidate)
  const material = useRef(null)
  useBackdropLightmap([material])
  const normalScale = useMemo(() => new Vector2(0.22, 0.22), [])
  const geometry = useMemo(() => withLightmapUv(new PlaneGeometry(12, 12), backdropLightmapUv1.floor), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  useEffect(() => {
    albedo.colorSpace = SRGBColorSpace
    roughnessMap.colorSpace = NoColorSpace
    normalMap.colorSpace = NoColorSpace
    for (const texture of [albedo, roughnessMap, normalMap]) {
      texture.wrapS = RepeatWrapping
      texture.wrapT = RepeatWrapping
      texture.repeat.set(TILE_REPEAT, TILE_REPEAT)
      texture.center.set(0.5, 0.5)
      texture.rotation = 0
      texture.needsUpdate = true
    }
    invalidate()
  }, [albedo, roughnessMap, normalMap, invalidate])

  useEffect(() => {
    onLoaded?.()
  }, [onLoaded])

  return (
    <mesh position={[0, 0.004, 0.75]} rotation={[-Math.PI / 2, 0, 0]} geometry={geometry} receiveShadow>
      <meshStandardMaterial
        ref={material}
        map={albedo}
        roughnessMap={roughnessMap}
        normalMap={normalMap}
        normalScale={normalScale}
        roughness={0.96}
        color="#b29c7c"
      />
    </mesh>
  )
}
