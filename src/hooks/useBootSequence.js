import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BOOT_TIMELINE, INITIAL_BOOT_STEP } from '../config/boot.js'
import { playStartupSound } from '../lib/audio/startupAudio.js'

/**
 * Runs the power-on sequence (config/boot.js) once the scene is ready, at most once per
 * mount. With reduced motion the room jumps straight to 'ready', silently.
 *
 * Returns the current step and `clockStart`, a ref holding the performance.now() at which
 * the current timed effect (the lamp boot flicker) started.
 */
export function useBootSequence({ sceneReady, reducedMotion, soundEnabled }) {
  const [bootStep, setBootStep] = useState(INITIAL_BOOT_STEP)
  const clockStart = useRef(0)
  const started = useRef(false)
  // Read when the sequence starts; toggling the sound must not restart it.
  const soundEnabledRef = useRef(soundEnabled)
  // Synced in a layout effect (not during render), which still runs before the boot effect below.
  useLayoutEffect(() => {
    soundEnabledRef.current = soundEnabled
  }, [soundEnabled])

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
    const timers = BOOT_TIMELINE.map(({ step, at, restartClock }) => {
      const enter = () => {
        if (restartClock) clockStart.current = performance.now()
        setBootStep(step)
      }
      if (at > 0) return window.setTimeout(enter, at)
      enter()
      return 0
    })
    if (soundEnabledRef.current) void playStartupSound()
    return () => timers.forEach(window.clearTimeout)
  }, [sceneReady, reducedMotion])

  return { bootStep, clockStart }
}
