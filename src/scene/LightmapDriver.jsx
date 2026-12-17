import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BOOT_LAMP_SUPPLY, LAMP_FAULT, NIGHT_STREET_LIGHT, ROOM_POWER_EASE_SECONDS, isLampOff } from '../config/boot.js'
import { ENVIRONMENT_INTENSITY, KEY_LIGHT, LITE_KEY_INTENSITY } from '../config/scene.js'
import { setLampLightmapFactor, setRoomLightmapPower } from '../lib/lightmap/registry.js'
import { createFilament, createLooseContact, sampleSteps } from '../lib/math/filament.js'
import { useScene } from './SceneContext.js'

/**
 * Drives the baked lighting (lib/lightmap/registry.js) from the boot sequence: the room
 * atlases, the reflections and the street light ease towards roomPower; the lamp atlases follow the lamp on
 * their own: off while the room is dark, the boot flicker during lamp-flicker, then a loose contact that
 * fails now and then. The filament carries its heat from one step to the next.
 */
export default function LightmapDriver() {
  const { roomPower, reducedMotion, lite, bootStep, bootClockStart } = useScene()
  const invalidate = useThree((state) => state.invalidate)
  const lampOff = isLampOff(bootStep)
  const bulb = useRef(null)
  const power = useRef(roomPower)

  // Under frameloop="demand" (reduced motion) nothing else schedules the frame that applies these.
  useEffect(() => invalidate(), [roomPower, lampOff, invalidate])

  useFrame(({ scene }, delta) => {
    const gap = roomPower - power.current
    power.current =
      reducedMotion || Math.abs(gap) < 0.002 ? roomPower : power.current + gap * (1 - Math.exp(-delta / ROOM_POWER_EASE_SECONDS))
    setRoomLightmapPower(power.current)
    scene.environmentIntensity = ENVIRONMENT_INTENSITY * power.current
    const street = scene.getObjectByName(KEY_LIGHT.name)
    if (street) {
      const full = lite ? LITE_KEY_INTENSITY : KEY_LIGHT.intensity
      street.intensity = full * (NIGHT_STREET_LIGHT + (1 - NIGHT_STREET_LIGHT) * power.current)
    }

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
