import { useState } from 'react'

/**
 * Tracks the independently loaded parts of the scene (`parts` is read once, on mount).
 * A part counts as loaded when it finished or failed (its error boundary reports it too),
 * so one broken asset never leaves the boot sequence waiting in the dark.
 * Returns { ready, loaded } where loaded[part] is a stable callback that marks the part.
 */
export function useScenePartsLoaded(parts) {
  const [done, setDone] = useState(() => Object.fromEntries(parts.map((part) => [part, false])))
  const [loaded] = useState(() =>
    Object.fromEntries(parts.map((part) => [part, () => setDone((state) => (state[part] ? state : { ...state, [part]: true }))])),
  )
  return { ready: Object.values(done).every(Boolean), loaded }
}
