const SOFTWARE_RENDERERS = /swiftshader|llvmpipe|softpipe|basic render|software/i

/**
 * Classifies a WebGL probe: 'none' (no context at all), 'software' (the GPU is not used:
 * hardware acceleration is off or the GPU is blocklisted, so the scene would crawl at a few
 * frames per second) or 'hardware'.
 * probe: { context: boolean, hardwareContext: boolean, renderer: string }
 */
export function classifyWebGL({ context, hardwareContext, renderer = '' }) {
  if (!context) return 'none'
  if (!hardwareContext || SOFTWARE_RENDERERS.test(renderer)) return 'software'
  return 'hardware'
}

function probeContext(attributes) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', attributes) || canvas.getContext('webgl', attributes)
  if (!context) return { context: null, renderer: '' }
  const info = context.getExtension('WEBGL_debug_renderer_info')
  const renderer = info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  // Release the probe context right away: browsers cap the number of live contexts.
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return { context, renderer }
}

/**
 * Probes WebGL before mounting the R3F Canvas, so browsers without it get the static
 * fallback instead of a blank page, and browsers that only render it in software (hardware
 * acceleration disabled) are told so instead of running the scene at ~2 FPS.
 * failIfMajorPerformanceCaveat makes the browser refuse a software-rendered context.
 */
export function getWebGLSupport() {
  if (typeof document === 'undefined') return 'none'
  try {
    const hardware = probeContext({ failIfMajorPerformanceCaveat: true })
    const any = hardware.context ? hardware : probeContext({})
    return classifyWebGL({ context: Boolean(any.context), hardwareContext: Boolean(hardware.context), renderer: any.renderer })
  } catch {
    return 'none'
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
