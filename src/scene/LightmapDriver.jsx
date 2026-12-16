import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BOOT_LAMP_SUPPLY, LAMP_FAULT, isLampOff } from '../config/boot.js'
import { setLampLightmapFactor, setRoomLightmapPower } from '../lib/lightmap/registry.js'
import { createFilament, createLooseContact, sampleSteps } from '../lib/math/filament.js'
import { useScene } from './SceneContext.js'

/**
 * Drives the baked lighting (lib/lightmap/registry.js) from the boot sequence: the room
 * atlases follow roomPower; the lamp atlases follow the lamp, independently of roomPower:
 * off during off/breaker, the boot flicker during lamp-flicker, then a loose contact that
 * fails now and then. The filament carries its heat from one step to the next.
 */
export default function LightmapDriver() {
  const { roomPower, reducedMotion, bootStep, bootClockStart } = useScene()
  const invalidate = useThree((state) => state.invalidate)
  const lampOff = isLampOff(bootStep)
  const bulb = useRef(null)

  useEffect(() => {
    setRoomLightmapPower(roomPower)
    invalidate()
  }, [roomPower, invalidate])

  useEffect(() => {
    setLampLightmapFactor(lampOff ? 0 : 1)
    invalidate()
  }, [lampOff, invalidate])

  useFrame((_state, delta) => {
    if (lampOff) {
      bulb.current = null
      setLampLightmapFactor(0)
      return
    }
    if (reducedMotion) {
      setLampLightmapFactor(1)
      return
    }
    bulb.current ??= { filament: createFilament(), contact: createLooseContact(LAMP_FAULT) }
    const { filament, contact } = bulb.current
    const supply =
      bootStep === 'lamp-flicker' ? sampleSteps(BOOT_LAMP_SUPPLY, (performance.now() - bootClockStart.current) / 1000) : contact(delta)
    setLampLightmapFactor(filament.step(supply, delta))
  })

  return null
}
