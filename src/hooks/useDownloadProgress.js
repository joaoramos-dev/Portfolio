import { useEffect, useState } from 'react'
import { SCENE_DOWNLOAD_BYTES } from '../config/assetManifest.js'

const SCENE_ASSET = /\/(models|textures|basis)\//

/** Share (0..1) of the scene's bytes that have arrived, cached files included. Only grows. */
export function useDownloadProgress() {
  const [share, setShare] = useState(0)
  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return undefined
    // Keyed by URL: a preloaded model is reported by its <link> and again by the loader.
    const sizes = new Map()
    const observer = new PerformanceObserver((list) => {
      for (const { name, decodedBodySize } of list.getEntries()) {
        if (SCENE_ASSET.test(name)) sizes.set(name, Math.max(decodedBodySize, sizes.get(name) ?? 0))
      }
      const received = [...sizes.values()].reduce((sum, size) => sum + size, 0)
      setShare(Math.min(1, received / SCENE_DOWNLOAD_BYTES))
    })
    observer.observe({ type: 'resource', buffered: true })
    return () => observer.disconnect()
  }, [])
  return share
}
