import { useCallback, useState } from 'react'
import { readSoundEnabled, writeSoundEnabled } from '../lib/audio/soundPreference.js'

/** [enabled, toggle] for the startup sound, persisted in localStorage. */
export function useSoundPreference() {
  const [enabled, setEnabled] = useState(readSoundEnabled)
  const toggle = useCallback(() => {
    setEnabled((value) => {
      writeSoundEnabled(!value)
      return !value
    })
  }, [])
  return [enabled, toggle]
}
