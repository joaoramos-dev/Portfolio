import { useEffect, useState } from 'react'
import { useDownloadProgress } from '../hooks/useDownloadProgress.js'
import { prefersReducedMotion } from '../hooks/useReducedMotion.js'
import { useT } from '../i18n/index.js'

// Covers the filament's fade plus the curtain's (delay + duration) in styles/loading-overlay.css.
const REVEAL_MS = 1700
/** Share of the line filled by the downloads; the rest is the warm-up (SceneWarmup). */
const DOWNLOAD_SHARE = 0.85

/**
 * The curtain: an opaque screen with a thin filament that heats up as the scene loads, so no
 * half-loaded room is ever visible. index.html ships the same markup for the first paint. When
 * the scene is ready the filament goes out and the curtain fades to the dark room, where the
 * boot sequence starts.
 */
export default function LoadingOverlay({ done }) {
  const downloaded = useDownloadProgress()
  const [visible, setVisible] = useState(true)
  const t = useT()

  useEffect(() => {
    if (!done) return undefined
    const timer = window.setTimeout(() => setVisible(false), prefersReducedMotion() ? 0 : REVEAL_MS)
    return () => window.clearTimeout(timer)
  }, [done])

  if (!visible) return null
  const filled = done ? 1 : downloaded * DOWNLOAD_SHARE
  return (
    <div className={`loading-overlay${done ? ' is-done' : ''}`} aria-busy={!done}>
      <span className="sr-only" role="status">
        {t(done ? 'loading.ready' : 'loading.progress')}
      </span>
      <span className="loading-overlay__filament" aria-hidden="true">
        <span style={{ transform: `scaleX(${filled})` }} />
      </span>
      <span className="loading-overlay__label" aria-hidden="true">
        {t('loading.progress')}
      </span>
    </div>
  )
}
