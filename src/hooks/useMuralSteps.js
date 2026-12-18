import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MURAL_STEP_SETTLE_MS } from '../config/scene.js'
import { BOARD_STEP, createWheelGesture, keyStep, nextStep, previousStep, swipeDirection } from '../lib/muralSteps.js'

/**
 * Scroll-through of the mural papers while the mural is focused: wheel/trackpad (one step per
 * gesture), vertical swipe and ↑ ↓ PageUp PageDown Home End. `muralStep` is BOARD_STEP (the
 * whole board) or a paper index; it returns to the board whenever the mural loses focus.
 * Input is ignored while the focus camera or a step transition is still moving.
 */
export function useMuralSteps({ focus, cameraMoving, count, reducedMotion }) {
  const [muralStep, setMuralStep] = useState(BOARD_STEP)
  const [stepMoving, setStepMoving] = useState(false)
  const stepRef = useRef(BOARD_STEP)
  const settleTimer = useRef(0)
  const muralFocused = focus === 'mural'

  const goToMuralStep = useCallback(
    (step) => {
      if (step === stepRef.current) return
      stepRef.current = step
      setMuralStep(step)
      window.clearTimeout(settleTimer.current)
      if (reducedMotion) return
      setStepMoving(true)
      settleTimer.current = window.setTimeout(() => setStepMoving(false), MURAL_STEP_SETTLE_MS)
    },
    [reducedMotion],
  )

  // Leaving the mural resets it: the next visit starts from the whole board.
  const [wasFocused, setWasFocused] = useState(muralFocused)
  if (wasFocused !== muralFocused) {
    setWasFocused(muralFocused)
    if (!muralFocused) setMuralStep(BOARD_STEP)
  }
  // A new number of stops (the screen crossed the phone width) also starts from the board.
  const [stopCount, setStopCount] = useState(count)
  if (stopCount !== count) {
    setStopCount(count)
    setMuralStep(BOARD_STEP)
  }
  useLayoutEffect(() => {
    stepRef.current = muralStep
  }, [muralStep])

  useEffect(() => () => window.clearTimeout(settleTimer.current), [])

  const listening = muralFocused && !cameraMoving && !stepMoving
  useEffect(() => {
    if (!listening) return undefined
    const gesture = createWheelGesture()
    let touchStartY = null
    const move = (direction) => {
      if (!direction) return
      goToMuralStep(direction > 0 ? nextStep(stepRef.current, count) : previousStep(stepRef.current, count))
    }
    const handleWheel = (event) => {
      if (event.ctrlKey) return // pinch-zoom gesture, not a scroll
      move(gesture.feed(event.deltaY, event.deltaMode, event.timeStamp))
    }
    const handleTouchStart = (event) => {
      touchStartY = event.touches[0]?.clientY ?? null
    }
    const handleTouchEnd = (event) => {
      if (touchStartY === null) return
      move(swipeDirection(touchStartY, event.changedTouches[0]?.clientY ?? touchStartY))
      touchStartY = null
    }
    const handleKey = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"]')) return
      const step = keyStep(event.key, stepRef.current, count)
      if (step === null) return
      event.preventDefault()
      goToMuralStep(step)
    }
    window.addEventListener('wheel', handleWheel, { passive: true })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchend', handleTouchEnd, { passive: true })
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('wheel', handleWheel)
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('touchend', handleTouchEnd)
      window.removeEventListener('keydown', handleKey)
    }
  }, [listening, count, goToMuralStep])

  return { muralStep, goToMuralStep, muralMoving: stepMoving }
}
