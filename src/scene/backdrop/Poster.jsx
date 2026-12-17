import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { SRGBColorSpace } from 'three'
import { ASSET_URLS } from '../../config/assets.js'
import { BACKDROP_POSTER } from '../../config/scene.js'
import { setPointing } from '../../lib/cursor.js'
import { useSharedKTX2 } from '../../lib/ktx2/useSharedKTX2.js'
import { ROOM_GLOW_PATCH } from '../../lib/lightmap/registry.js'
import { useScene } from '../SceneContext.js'

const FACING_ROOM = [0, Math.PI / 2, 0]
const glowCacheKey = () => ROOM_GLOW_PATCH.key

/**
 * Resident Evil 2 cover print (© CAPCOM, fan tribute) in a thin black frame, hung on the wall. It is not in the lightmap bake,
 * so the baked bounce/lamp light the wall receives there is approximated by a dim emissive
 * copy of the print (BACKDROP_POSTER.ambient); the realtime key light adds on top.
 * Clicking it from the overview starts the easter egg (hooks/useIntruder.js).
 */
export default function Poster() {
  const { interactionsEnabled, intruderPhase, provokeIntruder } = useScene()
  const clickable = interactionsEnabled && !intruderPhase
  const [print] = useSharedKTX2([ASSET_URLS.wallTextures.poster])
  const invalidate = useThree((state) => state.invalidate)
  const { center, printSize, frameWidth, depth, ambient } = BACKDROP_POSTER
  const [x, y, z] = center
  const [printWidth, printHeight] = printSize

  useEffect(() => {
    print.colorSpace = SRGBColorSpace
    print.needsUpdate = true
    invalidate()
  }, [print, invalidate])

  useEffect(() => () => setPointing(false), [])

  return (
    <group
      position={[x + depth / 2 + 0.002, y, z]}
      onClick={(event) => {
        if (!clickable) return
        event.stopPropagation()
        setPointing(false)
        provokeIntruder()
      }}
      onPointerOver={() => clickable && setPointing(true)}
      onPointerOut={() => setPointing(false)}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[depth, printHeight + frameWidth * 2, printWidth + frameWidth * 2]} />
        <meshStandardMaterial color="#141210" roughness={0.45} />
      </mesh>
      <mesh position={[depth / 2 + 0.0008, 0, 0]} rotation={FACING_ROOM} receiveShadow>
        <planeGeometry args={printSize} />
        <meshStandardMaterial
          map={print}
          emissiveMap={print}
          emissive={ambient}
          roughness={0.7}
          onBeforeCompile={ROOM_GLOW_PATCH.apply}
          customProgramCacheKey={glowCacheKey}
        />
      </mesh>
    </group>
  )
}
