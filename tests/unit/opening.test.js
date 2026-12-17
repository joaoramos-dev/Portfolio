import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SCENE_DOWNLOAD_BYTES } from '../../src/config/assetManifest.js'
import { BOOT_TIMELINE, INITIAL_BOOT_STEP, ROOM_POWER_BY_STEP, isLampOff, isMonitorOff, isRoomLit } from '../../src/config/boot.js'

const steps = [INITIAL_BOOT_STEP, ...BOOT_TIMELINE.map(({ step }) => step)]

describe('opening sequence (config/boot.js)', () => {
  it('runs in time order and ends interactive', () => {
    const times = BOOT_TIMELINE.map(({ at }) => at)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(steps.at(-1)).toBe('ready')
  })

  it('only ever brightens the room, up to the baked level', () => {
    const power = steps.map((step) => ROOM_POWER_BY_STEP[step])
    expect(power).toEqual([...power].sort((a, b) => a - b))
    expect(power.at(-1)).toBe(1)
  })

  it('lights the lamp, then the room controls, then the monitor', () => {
    const first = (test) => steps.findIndex(test)
    expect(first((step) => !isLampOff(step))).toBeLessThan(first(isRoomLit))
    expect(first(isRoomLit)).toBeLessThan(first((step) => !isMonitorOff(step)))
    expect(isRoomLit('ready')).toBe(true)
    expect(isMonitorOff('ready')).toBe(false)
  })
})

describe('loading line (config/assetManifest.js)', () => {
  it('knows the size of the files the scene downloads, within 5%', () => {
    const bytes = ['models', 'textures', 'basis']
      .flatMap((folder) => readdirSync(join('public', folder), { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .reduce((sum, entry) => sum + statSync(join(entry.parentPath, entry.name)).size, 0)
    expect(Math.abs(bytes / SCENE_DOWNLOAD_BYTES - 1)).toBeLessThan(0.05)
  })
})
