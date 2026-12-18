// Draws the CRT screen (boot log or terminal) on a 2D canvas. No React and no state:
// every function takes the canvas context and what to show.
import { CRT_BOOT_HEADERS, CRT_BOOT_LINES } from '../config/boot.js'
import { CRT_SCREEN } from '../config/scene.js'
import { TERMINAL_PROMPT } from '../data/profile.js'

const { width: WIDTH, height: HEIGHT } = CRT_SCREEN
const FONT = '9px "DM Mono", Consolas, monospace'
const TITLE_FONT = '8px "DM Mono", Consolas, monospace'
const PROMPT = `${TERMINAL_PROMPT} `
const WINDOW_TITLE = 'joaoramos@dev: ~'
const TEXT_X = 13
const LINE_HEIGHT = 13
const MAX_TEXT_WIDTH = WIDTH - 26
const BOOT_VISIBLE_LINES = 10

/** Number of transcript rows visible at once. */
export const VISIBLE_ROWS = 10
/** Scrollbar track, in screen pixels. */
export const SCROLLBAR = { x: 293, y: 31, width: 3, height: 180 }
/** Pointer presses this close to the right edge (and within the track height) hit the scrollbar. */
export const SCROLLBAR_HIT_WIDTH = 12

const clamp01 = (value) => Math.max(0, Math.min(1, value))

/** Largest scroll offset (rows scrolled up from the bottom) for a transcript of `rowCount` rows. */
export const maxScrollOffset = (rowCount) => Math.max(0, rowCount - VISIBLE_ROWS)

/** Scrollbar thumb geometry for the current scroll state. */
export function getScrollbarThumb(rowCount, scrollOffset) {
  const maxOffset = maxScrollOffset(rowCount)
  const height = Math.min(SCROLLBAR.height, Math.max(18, SCROLLBAR.height * Math.min(1, VISIBLE_ROWS / Math.max(1, rowCount))))
  const travel = SCROLLBAR.height - height
  const progress = maxOffset ? Math.min(1, scrollOffset / maxOffset) : 0
  return { y: SCROLLBAR.y + (1 - progress) * travel, height, travel, maxOffset }
}

/** Scroll offset that puts the thumb's grab point under pointer y. */
export function scrollOffsetAt(pointerY, { grabOffset, travel, maxOffset }) {
  const progress = clamp01((pointerY - SCROLLBAR.y - grabOffset) / Math.max(1, travel))
  return Math.round((1 - progress) * maxOffset)
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}

/** Clears the canvas and draws the dark glass with its thin phosphor border. */
export function drawGlass(context) {
  context.setTransform(CRT_SCREEN.scale, 0, 0, CRT_SCREEN.scale, 0, 0)
  context.clearRect(0, 0, WIDTH, HEIGHT)
  roundedRect(context, 0.5, 0.5, WIDTH - 1, HEIGHT - 1, 4)
  context.fillStyle = '#030705'
  context.fill()
  context.strokeStyle = 'rgba(121,190,145,.48)'
  context.lineWidth = 1
  context.stroke()
}

/** BIOS/bootloader/kernel log: the last ten of `visibleLines` lines plus a block cursor. */
export function drawBootScreen(context, { bootStep, visibleLines }) {
  drawGlass(context)
  context.save()
  context.beginPath()
  context.rect(1, 1, WIDTH - 2, HEIGHT - 2)
  context.clip()
  context.fillStyle = '#a8d7a6'
  context.shadowColor = 'rgba(108,220,122,.65)'
  context.shadowBlur = 8
  context.font = FONT
  context.fillText(CRT_BOOT_HEADERS[bootStep] ?? CRT_BOOT_HEADERS['crt-services'], 18, 28)
  CRT_BOOT_LINES.slice(Math.max(0, visibleLines - BOOT_VISIBLE_LINES), visibleLines).forEach((line, index) =>
    context.fillText(line, 18, 45 + index * LINE_HEIGHT),
  )
  context.fillRect(18, Math.min(HEIGHT - 20, 50 + Math.min(visibleLines, BOOT_VISIBLE_LINES) * LINE_HEIGHT), 7, 10)
  context.restore()
}

export function drawTitleBar(context, title = WINDOW_TITLE) {
  const gradient = context.createLinearGradient(0, 0, 0, 24)
  gradient.addColorStop(0, '#151a17')
  gradient.addColorStop(1, '#0b100d')
  context.fillStyle = gradient
  context.fillRect(1, 1, WIDTH - 2, 23)
  context.strokeStyle = 'rgba(139,180,147,.28)'
  context.beginPath()
  context.moveTo(1, 24.5)
  context.lineTo(WIDTH - 1, 24.5)
  context.stroke()
  ;['#bd7669', '#c3a86c', '#7cad7b'].forEach((color, index) => {
    context.beginPath()
    context.arc(15 + index * 11, 12, 3, 0, Math.PI * 2)
    context.fillStyle = color
    context.fill()
  })
  context.font = TITLE_FONT
  context.fillStyle = '#87958a'
  context.textAlign = 'center'
  context.fillText(title, WIDTH / 2, 15)
  context.font = '11px Arial, sans-serif'
  context.fillStyle = '#6f7e72'
  context.fillText('×', WIDTH - 11, 15)
  context.textAlign = 'left'
}

/** Transcript entries as display rows (one per line, before wrapping). */
function toRows(transcript) {
  return transcript.flatMap((item) => {
    if (item.type === 'command') return [{ text: `${PROMPT}${item.text}`, type: 'command' }]
    if (item.type === 'project') return [{ text: item.name, type: 'link', href: item.href }]
    if (item.type === 'link') return [{ text: `${item.label}: ${item.text}`, type: 'link', href: item.href }]
    if (item.type === 'run') return [{ text: item.text, type: 'link', command: item.command }]
    return String(item.text)
      .split('\n')
      .map((text) => ({ text, type: 'output' }))
  })
}

/** Word-wraps a row to the screen width with the current font. */
function wrapRow(context, row) {
  const lines = []
  let line = ''
  for (const word of row.text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (line && context.measureText(candidate).width > MAX_TEXT_WIDTH) {
      lines.push(line)
      line = word
    } else line = candidate
  }
  if (line) lines.push(line)
  return lines.map((text) => ({ ...row, text }))
}

const ROW_COLORS = { command: '#e0e9dc', link: '#82cb92', output: '#b1c4b1' }

/**
 * The interactive terminal: title bar, the visible slice of the transcript, the prompt with
 * the typed `command` and a cursor ('block' while the input has focus, 'outline' when it
 * does not, none when the terminal is not interactive), and the scrollbar.
 * Returns { rowCount, linkRegions } for pointer hit-testing (screen pixel coordinates).
 */
export function drawTerminal(context, { transcript, command, cursor, scrollOffset }) {
  drawGlass(context)
  drawTitleBar(context)

  context.font = FONT
  const rows = toRows(transcript).flatMap((row) => wrapRow(context, row))
  const maxOffset = maxScrollOffset(rows.length)
  const end = Math.max(0, rows.length - Math.min(scrollOffset, maxOffset))
  const visibleRows = rows.slice(Math.max(0, end - VISIBLE_ROWS), end)
  const linkRegions = []

  context.save()
  context.beginPath()
  context.rect(1, 25, WIDTH - 2, HEIGHT - 26)
  context.clip()
  context.shadowColor = 'rgba(108,190,122,.2)'
  context.shadowBlur = 4
  let y = 49
  for (const row of visibleRows) {
    context.fillStyle = ROW_COLORS[row.type]
    context.fillText(row.text, TEXT_X, y)
    const rowWidth = Math.min(MAX_TEXT_WIDTH, context.measureText(row.text).width)
    if (row.type === 'link') {
      context.shadowBlur = 0
      context.strokeStyle = 'rgba(130,203,146,.4)'
      context.beginPath()
      context.moveTo(TEXT_X, y + 2)
      context.lineTo(TEXT_X + rowWidth, y + 2)
      context.stroke()
      if (row.href || row.command) {
        linkRegions.push({ x: TEXT_X, y: y - 10, width: rowWidth, height: LINE_HEIGHT, href: row.href, command: row.command })
      }
      context.shadowBlur = 4
    }
    y += LINE_HEIGHT
  }
  y += 7
  context.fillStyle = '#82cb92'
  context.fillText(PROMPT, TEXT_X, y)
  const promptWidth = context.measureText(PROMPT).width
  context.fillStyle = '#e0e9dc'
  context.fillText(command, TEXT_X + promptWidth, y)
  if (cursor) {
    const cursorX = TEXT_X + promptWidth + context.measureText(command).width + 1
    if (cursor === 'block') {
      context.fillStyle = '#9cd69a'
      context.fillRect(cursorX, y - 9, 6, 11)
    } else {
      context.strokeStyle = '#9cd69a'
      context.strokeRect(cursorX + 0.5, y - 8.5, 5, 10)
    }
  }
  context.restore()

  const thumb = getScrollbarThumb(rows.length, scrollOffset)
  context.fillStyle = 'rgba(25,42,31,.72)'
  context.fillRect(SCROLLBAR.x, SCROLLBAR.y, SCROLLBAR.width, SCROLLBAR.height)
  context.fillStyle = '#78a880'
  context.fillRect(SCROLLBAR.x, thumb.y, SCROLLBAR.width, thumb.height)

  return { rowCount: rows.length, linkRegions }
}
