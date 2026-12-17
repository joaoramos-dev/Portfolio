import { useCallback, useEffect, useRef, useState } from 'react'
import { END_SECONDS, INTRUDER_TIMELINE, VITALS_SECONDS, isIntruderOutside } from '../config/intruder.js'
import { playIntruderSound } from '../lib/audio/intruderAudio.js'

/**
 * Runs the easter egg behind the Resident Evil 2 print (config/intruder.js). `provokeIntruder`
 * starts it and moves the camera to the window; leaving that view early (Esc) calls it off.
 * With reduced motion only the CRT readout plays, silently and without camera moves.
 *
 * Returns the phase (null = nothing going on) and `intruderClock`, a ref holding the
 * performance.now() of the click.
 */
export function useIntruder({ focus, changeFocus, reducedMotion }) {
  const [phase, setPhase] = useState(null)
  const clock = useRef(0)
  const timers = useRef([])
  const stopSound = useRef(null)

  const cancel = useCallback(() => {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
    stopSound.current?.()
    stopSound.current = null
  }, [])
  useEffect(() => cancel, [cancel])

  const provokeIntruder = useCallback(() => {
    cancel()
    clock.current = performance.now()
    const schedule = (seconds, run) => timers.current.push(window.setTimeout(run, seconds * 1000))
    if (reducedMotion) {
      setPhase('vitals')
      schedule(VITALS_SECONDS, () => setPhase(null))
      return
    }
    stopSound.current = playIntruderSound()
    changeFocus('window')
    for (const { phase: next, at } of INTRUDER_TIMELINE) {
      if (at === 0) setPhase(next)
      else
        schedule(at, () => {
          setPhase(next)
          if (next === 'return') changeFocus('overview')
        })
    }
    schedule(END_SECONDS, () => setPhase(null))
  }, [cancel, changeFocus, reducedMotion])

  // Left the window before he was gone: the lamp and the CRT simply come back.
  const abandoned = isIntruderOutside(phase) && focus !== 'window'
  useEffect(() => {
    if (!abandoned) return
    cancel()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase(null)
  }, [abandoned, cancel])

  // The language switch leaves the dark too (scene-controls.css); it lives outside the canvas.
  const outside = isIntruderOutside(phase)
  useEffect(() => {
    document.body.classList.toggle('is-blackout', outside)
    return () => document.body.classList.remove('is-blackout')
  }, [outside])

  return { intruderPhase: phase, intruderClock: clock, provokeIntruder }
}
