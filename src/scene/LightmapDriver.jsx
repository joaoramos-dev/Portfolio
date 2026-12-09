import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BOOT_LAMP_KEYS, LAMP_CYCLE_SECONDS, LAMP_FLICKER_KEYS, LAMP_IDLE_FLICKER, isLampOff } from '../config/boot.js'
import { setLampLightmapFactor, setRoomLightmapPower } from '../lib/lightmap/registry.js'
import { sampleKeyframes } from '../lib/math/keyframes.js'
import { useScene } from './SceneContext.js'

/**
 * Drives the baked lighting (lib/lightmap/registry.js) from the boot sequence: the room
 * atlases follow roomPower; the lamp atlases follow the lamp, independently of roomPower:
 * off during off/breaker, the boot flicker during lamp-flicker, then a damped idle flicker.
 */
export default function LightmapDriver() {
  const { roomPower, reducedMotion, bootStep, bootClockStart } = useScene()
  const invalidate = useThree((state) => state.invalidate)
  const lampOff = isLampOff(bootStep)

  useEffect(() => {
    setRoomLightmapPower(roomPower)
    invalidate()
  }, [roomPower, invalidate])

  useEffect(() => {
    setLampLightmapFactor(lampOff ? 0 : 1)
    invalidate()
  }, [lampOff, invalidate])

  useFrame(({ clock }) => {
    if (lampOff) setLampLightmapFactor(0)
    else if (bootStep === 'lamp-flicker')
      setLampLightmapFactor(sampleKeyframes(BOOT_LAMP_KEYS, (performance.now() - bootClockStart.current) / 1000))
    else if (reducedMotion) setLampLightmapFactor(1)
    else
      setLampLightmapFactor(
        LAMP_IDLE_FLICKER.base + LAMP_IDLE_FLICKER.depth * sampleKeyframes(LAMP_FLICKER_KEYS, clock.elapsedTime % LAMP_CYCLE_SECONDS),
      )
  })

  return null
}
