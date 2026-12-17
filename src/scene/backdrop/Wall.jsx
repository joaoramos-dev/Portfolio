import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { BoxGeometry, NoColorSpace, PlaneGeometry, SRGBColorSpace, Vector2 } from 'three'
import { ASSET_URLS } from '../../config/assets.js'
import { BACKDROP_BASEBOARD, BACKDROP_WALL } from '../../config/scene.js'
import backdropLightmapUv1 from '../../data/backdropLightmapUv1.json'
import { useSharedKTX2 } from '../../lib/ktx2/useSharedKTX2.js'
import { withLightmapUv } from '../../lib/lightmap/texture.js'
import { PASSING_TRAIN_PATCH } from './passingTrain.js'
import { WINDOW_FIGURE_PATCH } from './windowFigure.js'
import { useBackdropLightmap } from './useBackdropLightmap.js'
import ErrorBoundary from '../../ui/ErrorBoundary.jsx'
import Poster from './Poster.jsx'
import WallPlant from './WallPlant.jsx'

const WALL_SIZE = BACKDROP_WALL.size
const WALL_Z = BACKDROP_WALL.position[2]
const { length: BASEBOARD_LENGTH, skirt, rail } = BACKDROP_BASEBOARD
const WALL_ROTATION = [0, Math.PI / 2, 0]
// What passes outside the window: the train, then the easter egg's visitor.
const WINDOW_SHADOWS = [PASSING_TRAIN_PATCH, WINDOW_FIGURE_PATCH]
const WALL_USER_DATA = {
  shaderPatch: {
    key: WINDOW_SHADOWS.map(({ key }) => key).join('-'),
    apply: (shader) => WINDOW_SHADOWS.forEach((patch) => patch.apply(shader)),
  },
}

/**
 * Plaster wall (with painted dado and chair rail), baseboard, the potted plant and the poster. Its
 * textures are baked offline by `npm run bake:wall`; the striped street light on it is the
 * realtime key light through the window (WindowOccluders.jsx), shaded by the passing train.
 */
export default function Wall({ onLoaded }) {
  const { albedo: albedoUrl, roughness: roughnessUrl, normal: normalUrl } = ASSET_URLS.wallTextures
  const [albedo, roughnessMap, normalMap] = useSharedKTX2([albedoUrl, roughnessUrl, normalUrl])
  const invalidate = useThree((state) => state.invalidate)
  // Wall + both baseboard pieces share the backdrop lightmap atlas (UV1 from the bake).
  const geometry = useMemo(
    () => ({
      wall: withLightmapUv(new PlaneGeometry(...WALL_SIZE), backdropLightmapUv1.wall),
      skirt: withLightmapUv(new BoxGeometry(...skirt.size, BASEBOARD_LENGTH), backdropLightmapUv1.baseboardSkirt),
      rail: withLightmapUv(new BoxGeometry(...rail.size, BASEBOARD_LENGTH), backdropLightmapUv1.baseboardRail),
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
    for (const texture of [roughnessMap, normalMap]) texture.colorSpace = NoColorSpace
    for (const texture of [albedo, roughnessMap, normalMap]) texture.needsUpdate = true
    invalidate()
  }, [albedo, roughnessMap, normalMap, invalidate])

  useEffect(() => {
    onLoaded?.()
  }, [onLoaded])

  return (
    <>
      <mesh position={BACKDROP_WALL.position} rotation={WALL_ROTATION} geometry={geometry.wall} receiveShadow>
        <meshStandardMaterial
          ref={wallMaterial}
          userData={WALL_USER_DATA}
          map={albedo}
          normalMap={normalMap}
          roughnessMap={roughnessMap}
          normalScale={normalScale}
          color="#a0a0a0"
          roughness={0.93}
        />
      </mesh>
      <mesh position={[...skirt.center, WALL_Z]} geometry={geometry.skirt} castShadow receiveShadow>
        <meshStandardMaterial ref={skirtMaterial} color="#3c2417" roughness={0.76} />
      </mesh>
      <mesh position={[...rail.center, WALL_Z]} geometry={geometry.rail} castShadow receiveShadow>
        <meshStandardMaterial ref={railMaterial} color="#624128" roughness={0.7} />
      </mesh>
      <ErrorBoundary label="WallPlant">
        <WallPlant />
      </ErrorBoundary>
      <Poster />
    </>
  )
}
