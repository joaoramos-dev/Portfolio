import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { prefersReducedMotion } from '../hooks/useReducedMotion.js'
import { useT } from '../i18n/index.js'

// Matches the opacity transition in styles/loading-overlay.css.
const FADE_MS = 450

/**
 * HTML loading indicator shown over the (still dark) canvas until the scene reports it
 * is ready. It has no backdrop of its own, so fading it out does not alter the boot
 * sequence that starts right after. Progress comes from three's DefaultLoadingManager
 * (GLB, KTX2 and other loader requests).
 */
export default function LoadingOverlay({ done }) {
  const { progress } = useProgress()
  const [visible, setVisible] = useState(true)
  const t = useT()

  useEffect(() => {
    if (!done) return undefined
    const timer = window.setTimeout(() => setVisible(false), prefersReducedMotion() ? 0 : FADE_MS)
    return () => window.clearTimeout(timer)
  }, [done])

  if (!visible) return null
  const percent = done ? 100 : Math.min(99, Math.round(progress))
  return (
    <div className={`loading-overlay${done ? ' is-done' : ''}`} role="status" aria-live="polite" aria-busy={!done}>
      <span className="loading-overlay__label">{done ? t('loading.ready') : `${t('loading.progress')}… ${percent}%`}</span>
      <span className="loading-overlay__bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${percent / 100})` }} />
      </span>
    </div>
  )
}
