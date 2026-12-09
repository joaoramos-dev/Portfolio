import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

// Dev-only render stats. With EffectComposer the renderer submits several draw passes per
// frame, so we disable the automatic per-render reset and clear gl.info once per frame
// ourselves; that way the numbers describe a whole frame instead of the last pass.
export default function DevPerformanceOverlay() {
  const { gl } = useThree()
  const sample = useRef({ calls: 0, triangles: 0, textures: 0, geometries: 0 })
  const counter = useRef({ frames: 0, last: 0 })

  useEffect(() => {
    gl.info.autoReset = false
    counter.current.last = performance.now()
    const container = gl.domElement.parentElement || document.body
    const element = document.createElement('div')
    element.style.cssText =
      'position:fixed;left:8px;bottom:8px;z-index:2147483647;pointer-events:none;font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;color:#9f9;background:rgba(0,0,0,0.55);padding:4px 6px;border-radius:3px;white-space:pre;'
    container.appendChild(element)
    const interval = window.setInterval(() => {
      const now = performance.now()
      const elapsed = (now - counter.current.last) / 1000
      const fps = elapsed > 0 ? Math.round(counter.current.frames / elapsed) : 0
      counter.current.frames = 0
      counter.current.last = now
      const { calls, triangles, textures, geometries } = sample.current
      element.textContent = `FPS ${fps}  calls ${calls}  tris ${triangles}\ntex ${textures}  geo ${geometries}`
    }, 500)
    return () => {
      window.clearInterval(interval)
      element.remove()
      gl.info.autoReset = true
      gl.info.reset()
    }
  }, [gl])

  useFrame(() => {
    // Runs before the EffectComposer's priority-1 render, so the counters still hold the
    // previous completed frame; snapshot them, then reset for the frame about to render.
    const info = gl.info
    sample.current.calls = info.render.calls
    sample.current.triangles = info.render.triangles
    sample.current.textures = info.memory.textures
    sample.current.geometries = info.memory.geometries
    info.reset()
    counter.current.frames += 1
  })

  return null
}
