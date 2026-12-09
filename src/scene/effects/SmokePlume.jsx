import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BoxGeometry, Color, ShaderMaterial, Vector3 } from 'three'
import { SMOKE_FRAGMENT_SHADER, SMOKE_VERTEX_SHADER } from './smokeShader.js'

const MAX_STEPS = 16
const LOW_QUALITY_STEPS = 8
const COMPACT_VIEWPORT_WIDTH = 720
const FADE_IN_SECONDS = 1.4

/**
 * A raymarched smoke column rising `rise` metres from `position` inside a `width`-wide box.
 * Once `active`, it fades in and fills upwards over `fillDuration` seconds (after
 * `startDelay`). Without `animate` (reduced motion) it is shown fully formed and still.
 */
export default function SmokePlume({
  position,
  rise = 0.42,
  width = 0.16,
  opacity = 0.9,
  color = '#c2beb8',
  animate = true,
  active,
  fillDuration = 2.8,
  startDelay = 0,
  lowQuality = false,
}) {
  const { camera, size } = useThree()
  const invalidate = useThree((state) => state.invalidate)
  const plume = useRef(null)
  const activeAt = useRef(null)
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), [])
  // Created once on purpose: recompiling the raymarch shader on a prop change would stall a
  // frame. Prop-driven uniforms are synced instead (uOpacity per frame, uColor below).
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: opacity },
          uFill: { value: 0 },
          uSteps: { value: MAX_STEPS },
          uCameraPosition: { value: new Vector3() },
          uBoundsMin: { value: new Vector3() },
          uBoundsMax: { value: new Vector3() },
          uColor: { value: new Color(color) },
        },
        vertexShader: SMOKE_VERTEX_SHADER,
        fragmentShader: SMOKE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once on purpose (see above)
    [],
  )

  useEffect(() => {
    material.uniforms.uColor.value.set(color)
    invalidate()
  }, [material, color, invalidate])

  useEffect(() => {
    activeAt.current = active ? performance.now() + startDelay * 1000 : null
    invalidate()
  }, [active, startDelay, invalidate])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useFrame(() => {
    if (!plume.current) return
    const { uniforms } = material
    // Without animation (frameloop="demand") frames are not rendered continuously, so show
    // the plume fully formed instead of a fill-in that would never play.
    const elapsed =
      activeAt.current === null ? 0 : animate ? Math.max(0, (performance.now() - activeAt.current) / 1000) : Number.POSITIVE_INFINITY
    uniforms.uBoundsMin.value.set(position[0] - width / 2, position[1], position[2] - width / 2)
    uniforms.uBoundsMax.value.set(position[0] + width / 2, position[1] + rise, position[2] + width / 2)
    camera.getWorldPosition(uniforms.uCameraPosition.value)
    uniforms.uSteps.value = size.width < COMPACT_VIEWPORT_WIDTH || lowQuality ? LOW_QUALITY_STEPS : MAX_STEPS
    uniforms.uTime.value = animate ? elapsed : 0
    const fillProgress = Math.min(1, elapsed / fillDuration)
    uniforms.uFill.value = active ? fillProgress * fillProgress * (3 - 2 * fillProgress) : 0
    uniforms.uOpacity.value = active ? opacity * Math.min(1, elapsed / FADE_IN_SECONDS) : 0
    // The raymarch is the most expensive shader in the scene: skip it while fully transparent.
    plume.current.visible = uniforms.uOpacity.value > 0
  })

  return (
    <mesh
      ref={plume}
      geometry={geometry}
      material={material}
      position={[position[0], position[1] + rise / 2, position[2]]}
      scale={[width, rise, width]}
      frustumCulled={false}
    />
  )
}
