import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { CanvasTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { CRT_WARMUP_SECONDS, isCrtBootStep, isMonitorOff } from '../config/boot.js'
import { VITALS, isCrtDead } from '../config/intruder.js'
import { CRT_SCREEN, CRT_SCREEN_CENTER, CRT_SCREEN_ROTATION, TERMINAL_HTML_Z_INDEX_RANGE } from '../config/scene.js'
import { useFontReady } from '../lib/fonts.js'
import { openSafeLink } from '../lib/links.js'
import { screenUvToPixel } from '../lib/math/crt.js'
import { sampleSteps } from '../lib/math/filament.js'
import { useT } from '../i18n/index.js'
import { useScene } from '../scene/SceneContext.js'
import { output } from './commands.js'
import { drawSnakeGame, isCloseButton } from './renderSnake.js'
import { drawBootScreen, drawTerminal, getScrollbarThumb, SCROLLBAR, SCROLLBAR_HIT_WIDTH, scrollOffsetAt } from './renderTerminal.js'
import { drawVitals } from './renderVitals.js'
import TerminalInput from './TerminalInput.jsx'
import { useCrtBootLines } from './useCrtBootLines.js'
import { useSnake } from './useSnake.js'
import { useTerminal } from './useTerminal.js'

function useScreenTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = CRT_SCREEN.width * CRT_SCREEN.scale
    canvas.height = CRT_SCREEN.height * CRT_SCREEN.scale
    const canvasTexture = new CanvasTexture(canvas)
    canvasTexture.colorSpace = SRGBColorSpace
    canvasTexture.minFilter = LinearMipmapLinearFilter
    canvasTexture.magFilter = LinearFilter
    canvasTexture.generateMipmaps = true
    return canvasTexture
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

/** Redraws of the health readout per second: enough for its sweep, light on uploads. */
const VITALS_FPS = 30

const isTouchScreen = () => window.matchMedia('(pointer: coarse)').matches

const focusInput = (inputRef) => requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))

/**
 * The CRT glass: dead until the tube warms up, then the boot log during the crt-* boot steps,
 * then an interactive terminal (focused view only). The easter egg (config/intruder.js) cuts its
 * power and brings it back with a health readout. Clicks on the glass follow transcript links, drag the
 * scrollbar or focus the hidden input; the wheel scrolls the transcript.
 */
export default function MonitorScreen({ geometry }) {
  const { bootStep, focus, changeFocus, hover, terminalPointer, reducedMotion, intruderPhase } = useScene()
  const monitorOff = isMonitorOff(bootStep) || isCrtDead(intruderPhase)
  const showVitals = intruderPhase === 'vitals'
  const vitalsTime = useRef({ shown: 0, drawn: 0 })
  const screen = useRef(null)
  const invalidate = useThree((state) => state.invalidate)
  const t = useT()
  const terminal = useTerminal()
  const interactive = focus === 'computer' && bootStep === 'ready' && !showVitals && !monitorOff
  const crtBooting = isCrtBootStep(bootStep)
  const visibleBootLines = useCrtBootLines(crtBooting)
  const screenTexture = useScreenTexture()
  const inputRef = useRef(null)
  const [inputFocused, setInputFocused] = useState(false)
  // Hit-test data from the last terminal draw, in screen pixels.
  const layout = useRef({ rowCount: 0, linkRegions: [] })
  const scrollbarDrag = useRef(null)
  // A touch on empty glass that should bring up the keyboard when its click arrives.
  const typingTap = useRef(false)
  // Redraw once DM Mono is available; text drawn with the fallback font would otherwise stay.
  const fontReady = useFontReady('9px "DM Mono"')

  useEffect(() => {
    // On a touch screen the input waits for a tap: focus without a tap brings no keyboard, and
    // an input that already has the focus would not raise it on the next tap either.
    if (!interactive || isTouchScreen()) return undefined
    const frame = focusInput(inputRef)
    return () => cancelAnimationFrame(frame)
  }, [interactive, bootStep])

  const { closeProgram } = terminal
  const handleSnakeExit = useCallback(
    ({ eaten, best }) =>
      closeProgram([
        output(t('terminal.snake.result', { score: eaten.length, best })),
        ...(eaten.length ? [output(t('terminal.snake.eaten', { stacks: eaten.join(', ') }))] : []),
      ]),
    [closeProgram, t],
  )
  const snake = useSnake({ program: terminal.program, interactive, onExit: handleSnakeExit })
  const { game, best } = snake
  const gameOpen = game !== null
  // The on-screen keyboard would cover the game; with a real one the input keeps the focus.
  useEffect(() => {
    if (gameOpen && isTouchScreen()) inputRef.current?.blur()
  }, [gameOpen])

  const { transcript, command, scrollOffset } = terminal
  const cursor = interactive ? (inputFocused ? 'block' : 'outline') : null
  useEffect(() => {
    const context = screenTexture.image.getContext('2d')
    if (!context || showVitals) return
    if (crtBooting) drawBootScreen(context, { bootStep, visibleLines: visibleBootLines })
    else if (game) {
      const touch = isTouchScreen()
      drawSnakeGame(context, {
        game,
        labels: {
          score: t('terminal.snake.score', { score: game.eaten.length }),
          best: t('terminal.snake.best', { best }),
          hint: t(touch ? 'terminal.snake.hintTouch' : 'terminal.snake.hint'),
          again: t(touch ? 'terminal.snake.againTouch' : 'terminal.snake.again'),
        },
      })
    } else layout.current = drawTerminal(context, { transcript, command, cursor, scrollOffset })
    screenTexture.needsUpdate = true
    // Needed under frameloop="demand" (reduced motion): nothing else schedules a frame.
    invalidate()
  }, [
    screenTexture,
    transcript,
    command,
    cursor,
    crtBooting,
    bootStep,
    visibleBootLines,
    scrollOffset,
    fontReady,
    showVitals,
    game,
    best,
    t,
    invalidate,
  ])

  const conditionLabel = t('terminal.condition')
  useEffect(() => {
    if (!showVitals) return undefined
    vitalsTime.current = { shown: performance.now(), drawn: 0 }
    if (!reducedMotion) return undefined
    // Reduced motion: one still picture per condition, as frames only come on demand.
    const timers = VITALS.map(([at, vitals]) =>
      window.setTimeout(() => {
        drawVitals(screenTexture.image.getContext('2d'), { label: conditionLabel, vitals, time: null })
        screenTexture.needsUpdate = true
        invalidate()
      }, at * 1000),
    )
    return () => timers.forEach(window.clearTimeout)
  }, [showVitals, reducedMotion, screenTexture, conditionLabel, invalidate])

  // The mesh is mounted from the start so its shader is compiled behind the curtain.
  useFrame((_state, delta) => {
    if (!screen.current) return
    const now = performance.now()
    if (showVitals && !reducedMotion && now - vitalsTime.current.drawn > 1000 / VITALS_FPS - 4) {
      vitalsTime.current.drawn = now
      const time = (now - vitalsTime.current.shown) / 1000
      drawVitals(screenTexture.image.getContext('2d'), { label: conditionLabel, vitals: sampleSteps(VITALS, time), time })
      screenTexture.needsUpdate = true
    }
    const { material } = screen.current
    if (monitorOff) material.opacity = 0
    else if (reducedMotion || material.opacity > 0.995) material.opacity = 1
    else material.opacity += (1 - material.opacity) * (1 - Math.exp(-delta / CRT_WARMUP_SECONDS))
    screen.current.visible = material.opacity > 0
  })

  if (!geometry) return null

  const handlePointerDown = (event) => {
    if (monitorOff) return
    event.stopPropagation()
    typingTap.current = false
    if (!interactive) {
      changeFocus('computer')
      return
    }
    const { x, y } = event.uv ? screenUvToPixel(event.uv, CRT_SCREEN) : { x: -1, y: -1 }
    if (game) {
      if (isCloseButton({ x, y })) snake.exit()
      else snake.restart()
      if (!isTouchScreen()) focusInput(inputRef)
      return
    }
    const onScrollbar = x >= CRT_SCREEN.width - SCROLLBAR_HIT_WIDTH && y >= SCROLLBAR.y && y <= SCROLLBAR.y + SCROLLBAR.height
    if (onScrollbar) {
      const thumb = getScrollbarThumb(layout.current.rowCount, scrollOffset)
      if (thumb.maxOffset > 0) {
        const onThumb = y >= thumb.y && y <= thumb.y + thumb.height
        scrollbarDrag.current = { grabOffset: onThumb ? y - thumb.y : thumb.height / 2, travel: thumb.travel, maxOffset: thumb.maxOffset }
        if (!onThumb) terminal.setScrollOffset(scrollOffsetAt(y, scrollbarDrag.current))
        event.target.setPointerCapture(event.pointerId)
      }
      return
    }
    const link =
      event.uv &&
      layout.current.linkRegions.find(
        (region) => x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height,
      )
    if (link?.command) {
      if (inputRef.current) inputRef.current.value = ''
      terminal.submit(link.command)
      // On a touch screen the keyboard stays down: the next command is a tap away too.
      if (!isTouchScreen()) focusInput(inputRef)
      return
    }
    // openSafeLink only follows https:, mailto: and tel: links.
    if (link?.href && openSafeLink(link.href)) return
    // iOS only raises the on-screen keyboard for a focus() made inside the tap's click, so a touch
    // screen focuses in handleClick; a mouse or pen focuses right away.
    if (isTouchScreen()) typingTap.current = true
    else focusInput(inputRef)
  }

  const handleClick = (event) => {
    if (!typingTap.current) return
    typingTap.current = false
    event.stopPropagation()
    const input = inputRef.current
    if (!input) return
    // The keyboard may have been closed with the input still focused: refocus to bring it back.
    if (document.activeElement === input) input.blur()
    input.focus({ preventScroll: true })
  }

  return (
    <>
      <mesh
        ref={screen}
        geometry={geometry}
        onPointerEnter={() => {
          if (monitorOff) return
          terminalPointer.current = true
          hover('computer')
        }}
        onPointerLeave={() => {
          terminalPointer.current = false
          hover(null)
        }}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        onPointerMove={(event) => {
          if (!scrollbarDrag.current || !event.uv) return
          event.stopPropagation()
          terminal.setScrollOffset(scrollOffsetAt(screenUvToPixel(event.uv, CRT_SCREEN).y, scrollbarDrag.current))
        }}
        onPointerUp={(event) => {
          if (!scrollbarDrag.current) return
          scrollbarDrag.current = null
          event.target.releasePointerCapture(event.pointerId)
        }}
        onPointerCancel={() => {
          scrollbarDrag.current = null
        }}
        onWheel={(event) => {
          event.stopPropagation()
          const direction = Math.sign(event.nativeEvent.deltaY)
          if (direction) terminal.scrollBy(-direction, layout.current.rowCount)
        }}
      >
        <meshBasicMaterial
          map={screenTexture}
          transparent
          toneMapped={false}
          side={DoubleSide}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      {!monitorOff && (
        <Html
          transform
          position={CRT_SCREEN_CENTER}
          rotation={CRT_SCREEN_ROTATION}
          distanceFactor={0.5}
          pointerEvents="none"
          occlude={false}
          style={{ pointerEvents: 'none', opacity: 0 }}
          zIndexRange={TERMINAL_HTML_Z_INDEX_RANGE}
        >
          <TerminalInput
            inputRef={inputRef}
            terminal={terminal}
            disabled={!interactive}
            readOnly={gameOpen}
            labels={{ input: t('terminal.inputLabel'), output: t('terminal.outputLabel') }}
            onFocusChange={setInputFocused}
          />
        </Html>
      )}
    </>
  )
}
