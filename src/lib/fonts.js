import { useEffect, useState } from 'react'

/**
 * Returns false until the given CSS font (e.g. '9px "DM Mono"') is loaded, then true.
 * Canvas 2D text drawn before a web font finishes loading silently falls back to the
 * next family and is never redrawn, so canvases use this as a redraw trigger.
 * Resolves to true after `timeoutMs` even if the font never arrives (offline, blocked).
 */
export function useFontReady(font, timeoutMs = 3000) {
  // Not seeded from document.fonts.check(): it also returns true when no @font-face
  // matches yet, so an explicit load() is the reliable signal.
  const [ready, setReady] = useState(() => typeof document === 'undefined' || !document.fonts)
  useEffect(() => {
    if (ready) return undefined
    let active = true
    const finish = () => {
      if (active) setReady(true)
    }
    const timer = window.setTimeout(finish, timeoutMs)
    document.fonts.load(font).then(finish, finish)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [font, ready, timeoutMs])
  return ready
}
