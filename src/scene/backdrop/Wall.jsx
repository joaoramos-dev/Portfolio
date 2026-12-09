import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { BoxGeometry, DoubleSide, NoColorSpace, PlaneGeometry, SRGBColorSpace, Vector2 } from 'three'
import { ASSET_URLS } from '../../config/assets.js'
import backdropLightmapUv1 from '../../data/backdropLightmapUv1.json'
import { useSharedKTX2 } from '../../lib/ktx2/useSharedKTX2.js'
import { withLightmapUv } from '../../lib/lightmap/texture.js'
import { useBackdropLightmap } from './useBackdropLightmap.js'
import WallPlant from './WallPlant.jsx'

const WALL_SIZE = [3.6, 2.9]
const WALL_ROTATION = [0, Math.PI / 2, 0]

/**
 * Plaster wall with baseboard and the climbing plant. Its textures are baked offline by
 * `npm run bake:wall`; the window-light pattern is a separate unlit overlay.
 */
export default function Wall({ onLoaded }) {
  const { albedo: albedoUrl, roughness: roughnessUrl, normal: normalUrl, windowShadow: windowShadowUrl } = ASSET_URLS.wallTextures
  const [albedo, roughnessMap, normalMap, windowShadowMap] = useSharedKTX2([albedoUrl, roughnessUrl, normalUrl, windowShadowUrl])
  const invalidate = useThree((state) => state.invalidate)
  // Wall + both baseboard pieces share the backdrop lightmap atlas (UV1 from the bake).
  const geometry = useMemo(
    () => ({
      wall: withLightmapUv(new PlaneGeometry(...WALL_SIZE), backdropLightmapUv1.wall),
      skirt: withLightmapUv(new BoxGeometry(0.075, 0.3, 3.65), backdropLightmapUv1.baseboardSkirt),
      rail: withLightmapUv(new BoxGeometry(0.025, 0.035, 3.65), backdropLightmapUv1.baseboardRail),
    }),
    [],
  )
  useEffect(() => () => Object.values(geometry).forEach((item) => item.dispose()), [geometry])
  const wallMaterial = useRef(null)
  const skirtMaterial = useRef(null)
  const railMaterial = useRef(null)
  useBackdropLightmap([wallMaterial, skirtMaterial, railMaterial])
  const normalScale = useMemo(() => new Vector2(0.32, 0.32), [])

  useEffect(() => {
    albedo.colorSpace = SRGBColorSpace
    for (const texture of [roughnessMap, normalMap, windowShadowMap]) texture.colorSpace = NoColorSpace
    for (const texture of [albedo, roughnessMap, normalMap, windowShadowMap]) texture.needsUpdate = true
    invalidate()
  }, [albedo, roughnessMap, normalMap, windowShadowMap, invalidate])

  useEffect(() => {
    onLoaded?.()
  }, [onLoaded])

  return (
    <>
      <mesh position={[-0.2, 1.42, 1.16]} rotation={WALL_ROTATION} geometry={geometry.wall} receiveShadow>
        <meshStandardMaterial
          ref={wallMaterial}
          map={albedo}
          normalMap={normalMap}
          roughnessMap={roughnessMap}
          normalScale={normalScale}
          color="#a0a0a0"
          roughness={0.93}
        />
      </mesh>
      <mesh position={[-0.194, 1.42, 1.16]} rotation={WALL_ROTATION} renderOrder={1}>
        <planeGeometry args={WALL_SIZE} />
        <meshBasicMaterial map={windowShadowMap} transparent opacity={0.72} depthWrite={false} side={DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[-0.16, 0.18, 1.16]} geometry={geometry.skirt} castShadow receiveShadow>
        <meshStandardMaterial ref={skirtMaterial} color="#3c2417" roughness={0.76} />
      </mesh>
      <mesh position={[-0.115, 0.33, 1.16]} geometry={geometry.rail} castShadow receiveShadow>
        <meshStandardMaterial ref={railMaterial} color="#624128" roughness={0.7} />
      </mesh>
      <WallPlant />
    </>
  )
}
