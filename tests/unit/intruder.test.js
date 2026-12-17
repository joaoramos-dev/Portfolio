import { describe, expect, it } from 'vitest'
import { ShaderLib } from 'three'
import {
  END_SECONDS,
  figurePose,
  FOOTSTEPS,
  HAUNTED_LIGHT,
  INTRUDER_TIMELINE,
  isCrtDead,
  isIntruderOutside,
  isLampHaunted,
  LAMP_SUPPLY,
  shakeAt,
  VITALS,
  VITALS_SECONDS,
} from '../../src/config/intruder.js'
import { WINDOW } from '../../src/config/scene.js'
import { PASSING_TRAIN_PATCH } from '../../src/scene/backdrop/passingTrain.js'
import { figureOutline, WINDOW_FIGURE_PATCH } from '../../src/scene/backdrop/windowFigure.js'
import { heartbeat } from '../../src/terminal/renderVitals.js'

const startOf = (name) => INTRUDER_TIMELINE.find(({ phase }) => phase === name).at

describe('the visitor at the window', () => {
  it('runs its phases in order and gives every haunted one its light', () => {
    const starts = INTRUDER_TIMELINE.map(({ at }) => at)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
    expect(starts[0]).toBe(0)
    expect(END_SECONDS).toBeGreaterThan(starts.at(-1))
    for (const { phase } of INTRUDER_TIMELINE) expect(phase in HAUNTED_LIGHT).toBe(isLampHaunted(phase))
  })

  it('leaves the room as it was: nothing is haunted once it ends', () => {
    for (const check of [isIntruderOutside, isLampHaunted, isCrtDead]) expect(check(null)).toBe(false)
    expect(LAMP_SUPPLY.at(-1)[1]).toBe(1)
    expect(LAMP_SUPPLY.at(-1)[0]).toBeLessThan(startOf('vitals'))
  })

  it('never dips the lamp more than three times in a second', () => {
    const dips = LAMP_SUPPLY.filter(([, value], index) => index > 0 && value < LAMP_SUPPLY[index - 1][1]).map(([at]) => at)
    for (const start of dips) expect(dips.filter((at) => at >= start && at < start + 1).length).toBeLessThanOrEqual(3)
  })

  it('walks in from outside the lit band, only forward, and stops inside it before turning', () => {
    const frames = Array.from({ length: Math.ceil(startOf('strike') * 60) }, (_, frame) => figurePose(frame / 60))
    const [near, far] = WINDOW.wallBand.z
    expect(frames[0].z).toBeGreaterThan(far + 0.5)
    expect(frames.every(({ z }, index) => index === 0 || z <= frames[index - 1].z)).toBe(true)
    const stopped = figurePose(FOOTSTEPS.at(-1))
    expect(stopped.z).toBeGreaterThan(near)
    expect(stopped.z).toBeLessThan(far)
    expect(stopped.turn).toBe(0)
    expect(figurePose(startOf('strike')).turn).toBe(1)
    expect(figurePose(startOf('strike')).scale).toBe(1)
    expect(figurePose(startOf('return')).scale).toBeGreaterThan(5)
  })

  it('is broader facing the room than in profile', () => {
    const width = (turn) => {
      const across = figureOutline(turn).map(([x]) => x)
      return Math.max(...across) - Math.min(...across)
    }
    expect(width(1)).toBeGreaterThan(width(0) * 1.3)
  })

  it('shakes the camera only a little, and never before the first step', () => {
    expect(shakeAt(FOOTSTEPS[0] - 0.01)).toBe(0)
    for (let time = 0; time < END_SECONDS; time += 1 / 60) expect(Math.abs(shakeAt(time))).toBeLessThan(0.025)
  })

  it('masks the key light in the wall shader after the train', () => {
    const { vertexShader, fragmentShader } = ShaderLib.standard
    const shader = { uniforms: {}, vertexShader, fragmentShader }
    PASSING_TRAIN_PATCH.apply(shader)
    WINDOW_FIGURE_PATCH.apply(shader)
    expect(shader.uniforms.figureOn.value).toBe(0)
    expect(shader.fragmentShader).toContain('float figureShadow() {')
    expect(shader.fragmentShader).toContain('directLight.color *= 1.0 - trainShadow();')
    expect(shader.fragmentShader).toContain('directLight.color *= 1.0 - figureShadow();')
  })
})

describe('health readout', () => {
  it('recovers from DANGER to FINE before it goes away', () => {
    expect(VITALS.map(([, { name }]) => name)).toEqual(['DANGER', 'CAUTION', 'FINE'])
    expect(VITALS.at(-1)[0]).toBeLessThan(VITALS_SECONDS - 1)
  })

  it('draws a heartbeat that peaks once and rests at the baseline', () => {
    expect(heartbeat(0.4)).toBeGreaterThan(0.85)
    expect(Math.abs(heartbeat(0))).toBeLessThan(0.01)
    expect(Math.abs(heartbeat(0.99))).toBeLessThan(0.01)
  })
})
