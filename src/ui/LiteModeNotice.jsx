import { useState } from 'react'
import { useT } from '../i18n/index.js'

const STORAGE_KEY = 'portfolio:lite-notice-dismissed'

function wasDismissed() {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Small, non-blocking notice for the lite mode (WebGL rendered in software): tells the visitor
 * how to get the full scene. Dismissal lasts for the browser session.
 */
export default function LiteModeNotice() {
  const t = useT()
  const [dismissed, setDismissed] = useState(wasDismissed)
  if (dismissed) return null
  const dismiss = () => {
    setDismissed(true)
    try {
      window.sessionStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // Storage blocked: the notice just comes back on the next visit.
    }
  }
  return (
    <aside className="lite-notice" role="status">
      <p>{t('lite.notice')}</p>
      <button type="button" aria-label={t('lite.dismiss')} onClick={dismiss}>
        <span aria-hidden="true">×</span>
      </button>
    </aside>
  )
}
