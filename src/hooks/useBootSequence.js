import { useEffect, useRef, useState } from 'react'
import { BOOT_TIMELINE, INITIAL_BOOT_STEP } from '../config/boot.js'
import { playStartupSound, prepareStartupSound } from '../lib/audio/startupAudio.js'

/**
 * Runs the opening (config/boot.js) once the scene is ready, at most once per
 * mount, with the startup sound. With reduced motion the room jumps straight to 'ready', silently.
 *
 * Returns the current step and `clockStart`, a ref holding the performance.now() at which
 * the current timed effect (the lamp boot flicker) started.
 */
export function useBootSequence({ sceneReady, reducedMotion }) {
  const [bootStep, setBootStep] = useState(INITIAL_BOOT_STEP)
  const clockStart = useRef(0)
  const started = useRef(false)

  // Behind the curtain, so opening the audio device never stalls the lamp.
  useEffect(() => {
    if (!reducedMotion) prepareStartupSound()
  }, [reducedMotion])

  useEffect(() => {
    if (!sceneReady) return undefined
    if (reducedMotion) {
      started.current = true
      // Reduced motion skips the timeline: jumping to the final step here is the sync point.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBootStep('ready')
      return undefined
    }
    if (started.current) return undefined
    started.current = true
    const timers = BOOT_TIMELINE.map(({ step, at, restartClock, sound }) => {
      const enter = () => {
        if (restartClock) clockStart.current = performance.now()
        if (sound) void playStartupSound()
        setBootStep(step)
      }
      if (at > 0) return window.setTimeout(enter, at)
      enter()
      return 0
    })
    return () => timers.forEach(window.clearTimeout)
  }, [sceneReady, reducedMotion])

  return { bootStep, clockStart }
}
