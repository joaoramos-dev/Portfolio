import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CAMERA_SETTLE_MS } from '../config/scene.js'

/**
 * Which object the camera is focused on ('overview' | 'computer' | 'mural' | 'photo'), the
 * object hovered in the overview, and whether the camera is still travelling. Escape returns
 * to the overview. changeFocus and hover are stable, so the key listener is bound once.
 */
export function useFocusController(reducedMotion) {
  const [focus, setFocus] = useState('overview')
  const [hovered, setHovered] = useState(null)
  const [cameraMoving, setCameraMoving] = useState(false)
  const focusRef = useRef(focus)
  const reducedMotionRef = useRef(reducedMotion)
  useLayoutEffect(() => {
    reducedMotionRef.current = reducedMotion
  }, [reducedMotion])
  const settleTimer = useRef(0)

  const changeFocus = useCallback((nextFocus) => {
    if (nextFocus === focusRef.current) return
    focusRef.current = nextFocus
    window.clearTimeout(settleTimer.current)
    setHovered(null)
    setFocus(nextFocus)
    if (reducedMotionRef.current) {
      setCameraMoving(false)
      return
    }
    setCameraMoving(true)
    settleTimer.current = window.setTimeout(() => setCameraMoving(false), CAMERA_SETTLE_MS)
  }, [])

  // Hover highlights only exist in the overview.
  const hover = useCallback((object) => {
    if (focusRef.current === 'overview') setHovered(object)
  }, [])

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') changeFocus('overview')
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.clearTimeout(settleTimer.current)
    }
  }, [changeFocus])

  return { focus, changeFocus, hovered: focus === 'overview' ? hovered : null, hover, cameraMoving }
}
