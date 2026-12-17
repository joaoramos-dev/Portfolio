import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useScene } from '../SceneContext.js'
import { createTimetable, setTrainNose, TRAIN_AWAY } from './passingTrain.js'

/** Longest step the train takes in one frame, so it never jumps after a stall or a hidden tab. */
const MAX_STEP_SECONDS = 0.1

/** Moves the passing train's shadow (passingTrain.js) across the wall. Renders nothing. */
export default function PassingTrain() {
  const { intruderPhase } = useScene()
  const timetable = useRef(null)
  useEffect(() => () => setTrainNose(TRAIN_AWAY), [])
  useFrame((_state, delta) => {
    timetable.current ??= createTimetable()
    setTrainNose(timetable.current(Math.min(delta, MAX_STEP_SECONDS), intruderPhase !== null))
  })
  return null
}
