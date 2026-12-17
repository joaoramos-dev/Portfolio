import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createGame, pause, step, stepMilliseconds, turn } from './snake.js'

const BEST_KEY = 'portfolio:snake-best'
const KEY_DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}
/** Finger travel (CSS pixels) that counts as a turn. */
const SWIPE_PIXELS = 22
/** A swipe that was already on its way when the snake died must not start the next game. */
const RESTART_DELAY_MS = 500

// Storage can be blocked (private mode, cookies off): the record then lasts for the visit only.
function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY), 10) || 0
  } catch {
    return 0
  }
}
function storeBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, String(best))
  } catch {
    // Nothing to do: see readBest.
  }
}

/**
 * Plays the `snake` command while `program` ({ seed }, from useTerminal) is open: keys, swipes
 * anywhere on the page, the clock and the record. Keys are taken on the window before anything else
 * sees them, so Esc closes the game instead of leaving the computer. Losing the view or the window's
 * focus holds the game until the next direction.
 *
 * Returns { game, best, exit, restart }; game is null while closed. onExit receives { eaten, best }.
 */
export function useSnake({ program, interactive, onExit }) {
  const [game, setGame] = useState(null)
  const [openProgram, setOpenProgram] = useState(null)
  const [best, setBest] = useState(readBest)
  if (openProgram !== program) {
    setOpenProgram(program)
    setGame(program ? createGame(program.seed) : null)
  }
  const score = game?.eaten.length ?? 0
  if (score > best) setBest(score)
  useEffect(() => {
    if (best > 0) storeBest(best)
  }, [best])

  const [wasInteractive, setWasInteractive] = useState(interactive)
  if (wasInteractive !== interactive) {
    setWasInteractive(interactive)
    setGame(pause)
  }

  const latest = useRef(null)
  useLayoutEffect(() => {
    latest.current = { game, best, onExit }
  })
  const exit = useCallback(() => {
    const { game: current, best: record, onExit: close } = latest.current
    if (!current) return
    latest.current.game = null
    close({ eaten: current.eaten, best: record })
  }, [])
  const over = game?.phase === 'over'
  const diedAt = useRef(0)
  useEffect(() => {
    if (over) diedAt.current = performance.now()
  }, [over])
  const restart = useCallback(() => {
    if (performance.now() - diedAt.current < RESTART_DELAY_MS) return
    setGame((current) => (current?.phase === 'over' ? createGame(current.seed) : current))
  }, [])

  const playing = game?.phase === 'playing' && interactive
  const delay = stepMilliseconds(score)
  useEffect(() => {
    if (!playing) return undefined
    const timer = window.setInterval(() => setGame((current) => current && step(current)), delay)
    return () => window.clearInterval(timer)
  }, [playing, delay])

  const listening = game !== null && interactive
  useEffect(() => {
    if (!listening) return undefined
    const steer = (direction) => setGame((current) => current && turn(current, direction))

    const handleKey = (event) => {
      if (event.altKey || event.metaKey) return
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      const interrupt = event.ctrlKey && key === 'c'
      if (event.ctrlKey && !interrupt) return
      const direction = KEY_DIRECTIONS[key]
      if (direction) steer(direction)
      else if (interrupt || key === 'Escape' || key === 'q') exit()
      else if (key === 'Enter' || key === ' ') {
        // Enter and Space still press a focused button (the HUD).
        if (event.target.closest?.('button, a')) return
        if (!event.repeat) restart()
      } else return
      event.preventDefault()
      event.stopPropagation()
    }

    let anchor = null
    const handlePointerDown = (event) => {
      anchor = event.isPrimary ? [event.clientX, event.clientY] : null
    }
    const handlePointerMove = (event) => {
      if (!anchor || !event.isPrimary) return
      const x = event.clientX - anchor[0]
      const y = event.clientY - anchor[1]
      if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE_PIXELS) return
      anchor = [event.clientX, event.clientY]
      if (Math.abs(x) > Math.abs(y)) steer(x > 0 ? 'right' : 'left')
      else steer(y > 0 ? 'down' : 'up')
    }
    const handlePointerEnd = () => {
      anchor = null
    }
    const hold = () => setGame(pause)

    // Swipes steer instead of scrolling (scene-controls.css).
    document.body.classList.add('is-gaming')
    window.addEventListener('keydown', handleKey, true)
    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('pointermove', handlePointerMove, true)
    window.addEventListener('pointerup', handlePointerEnd, true)
    window.addEventListener('pointercancel', handlePointerEnd, true)
    window.addEventListener('blur', hold)
    return () => {
      document.body.classList.remove('is-gaming')
      window.removeEventListener('keydown', handleKey, true)
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('pointermove', handlePointerMove, true)
      window.removeEventListener('pointerup', handlePointerEnd, true)
      window.removeEventListener('pointercancel', handlePointerEnd, true)
      window.removeEventListener('blur', hold)
    }
  }, [listening, exit, restart])

  return { game, best, exit, restart }
}
