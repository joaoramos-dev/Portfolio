import { describe, expect, it } from 'vitest'
import { ShaderLib } from 'three'
import { PASSING_TRAIN, WINDOW } from '../../src/config/scene.js'
import {
  CAR_LENGTH,
  createTimetable,
  PASS_SECONDS,
  PASSING_TRAIN_PATCH,
  TRAIN_AWAY,
  TRAIN_LENGTH,
  WINDOW_FLICKER,
} from '../../src/scene/backdrop/passingTrain.js'

const FRAME = 1 / 60
const { car, window: pane, speed } = PASSING_TRAIN

describe('passing train', () => {
  it('waits, crosses the whole lit band once, then waits again', () => {
    const next = createTimetable({ firstWait: [1, 1], wait: [5, 5] })
    const noses = Array.from({ length: Math.ceil((1 + PASS_SECONDS + 4) / FRAME) }, () => next(FRAME))
    const passing = noses.filter((nose) => nose !== TRAIN_AWAY)
    expect(noses[30]).toBe(TRAIN_AWAY)
    expect(noses.at(-1)).toBe(TRAIN_AWAY)
    expect(passing[0]).toBeGreaterThan(WINDOW.wallBand.z[1])
    expect(passing.at(-1) + TRAIN_LENGTH).toBeLessThan(WINDOW.wallBand.z[0])
    expect(passing.every((nose, index) => index === 0 || nose < passing[index - 1])).toBe(true)
  })

  it('runs at the scale and speed of a metro train', () => {
    const scale = 2.75 / (car.roof - car.floor)
    expect(CAR_LENGTH * scale).toBeGreaterThan(16)
    expect(CAR_LENGTH * scale).toBeLessThan(23)
    expect(speed * scale * 3.6).toBeGreaterThan(50)
    expect(speed * scale * 3.6).toBeLessThan(80)
  })

  it('keeps the contrast of the passing windows low, as they flicker faster than 3 Hz', () => {
    expect(speed / pane.pitch).toBeGreaterThan(3)
    expect(WINDOW_FLICKER).toBeLessThan(0.5)
    // Neighbouring pillars never smear into each other, so the figure above is the real one.
    expect(pane.pitch - pane.width + PASSING_TRAIN.blur).toBeLessThan(pane.pitch)
  })
  it('fits its windows inside the car body', () => {
    expect(pane.width).toBeLessThan(pane.pitch)
    expect(pane.y[0]).toBeGreaterThan(car.floor)
    expect(pane.y[1]).toBeLessThan(car.roof)
    expect(CAR_LENGTH).toBeGreaterThan(car.windows * pane.pitch)
  })

  it('masks the key light in the standard material shader', () => {
    const { vertexShader, fragmentShader } = ShaderLib.standard
    const shader = { uniforms: {}, vertexShader, fragmentShader }
    PASSING_TRAIN_PATCH.apply(shader)
    expect(shader.uniforms.trainNose.value).toBe(TRAIN_AWAY)
    expect(shader.vertexShader).toContain('vWallPoint = ')
    expect(shader.fragmentShader).toContain('directLight.color *= 1.0 - trainShadow();')
  })
})
