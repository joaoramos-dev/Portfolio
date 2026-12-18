import { useEffect, useState } from 'react'
import { COMPACT_PAPER } from '../lib/muralViews.js'

// The canvas fills the window, so this matches CameraDirector's `size.width < maxWidth`.
const QUERY = `(max-width: ${COMPACT_PAPER.maxWidth - 0.02}px)`

const matchesCompact = () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches

/** Live: whether the mural uses its narrow-screen framing (COMPACT_PAPER). */
export function useCompactMural() {
  const [compact, setCompact] = useState(matchesCompact)
  useEffect(() => {
    const query = window.matchMedia(QUERY)
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return compact
}
