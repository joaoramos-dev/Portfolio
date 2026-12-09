import { useEffect, useState } from 'react'
import { CRT_BOOT_LINES, CRT_BOOT_LINE_INTERVAL_MS } from '../config/boot.js'

/** How many CRT boot log lines are visible: one more every interval while `booting`, else 0. */
export function useCrtBootLines(booting) {
  // Counts from the first line; reported as 0 while not booting (derived, no reset render).
  const [visibleLines, setVisibleLines] = useState(1)
  useEffect(() => {
    if (!booting) return undefined
    const interval = window.setInterval(() => {
      setVisibleLines((count) => Math.min(CRT_BOOT_LINES.length, count + 1))
    }, CRT_BOOT_LINE_INTERVAL_MS)
    return () => {
      window.clearInterval(interval)
      setVisibleLines(1)
    }
  }, [booting])
  return booting ? visibleLines : 0
}
