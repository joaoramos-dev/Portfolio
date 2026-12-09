/**
 * Feature-detects WebGL before mounting the R3F Canvas, so unsupported browsers (or
 * browsers with hardware acceleration disabled) get the static fallback instead of a
 * blank page.
 */
export function isWebGLAvailable() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!context) return false
    // Release the probe context right away: browsers cap the number of live contexts.
    context.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

/**
 * Watches a WebGL canvas for context loss. three.js already calls preventDefault() on
 * `webglcontextlost` (which allows the browser to restore the context) and re-uploads
 * its resources on `webglcontextrestored`. If the context is not restored within
 * `graceMs`, `onGiveUp` is called so the caller can show a fallback.
 * Returns a cleanup function.
 */
export function watchContextLoss(canvas, { onLost, onRestored, onGiveUp, graceMs = 3000 }) {
  let timer = 0
  const handleLost = () => {
    onLost?.()
    window.clearTimeout(timer)
    timer = window.setTimeout(() => onGiveUp?.(), graceMs)
  }
  const handleRestored = () => {
    window.clearTimeout(timer)
    timer = 0
    onRestored?.()
  }
  canvas.addEventListener('webglcontextlost', handleLost)
  canvas.addEventListener('webglcontextrestored', handleRestored)
  return () => {
    window.clearTimeout(timer)
    canvas.removeEventListener('webglcontextlost', handleLost)
    canvas.removeEventListener('webglcontextrestored', handleRestored)
  }
}
