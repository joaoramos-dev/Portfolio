// Draws the `snake` command on the CRT canvas. No React and no state, like renderTerminal.js.
import { CRT_SCREEN } from '../config/scene.js'
import { drawGlass, drawTitleBar } from './renderTerminal.js'
import { DIRECTIONS, GRID } from './snake.js'

const { width: WIDTH, height: HEIGHT } = CRT_SCREEN
const CELL = 10
const BOARD = { x: (WIDTH - GRID.columns * CELL) / 2, y: 48, width: GRID.columns * CELL, height: GRID.rows * CELL }
const FONT = '9px "DM Mono", Consolas, monospace'
const SMALL_FONT = '8px "DM Mono", Consolas, monospace'
const TEXT = '#b1c4b1'
const BRIGHT = '#e0e9dc'
const GREEN = [130, 203, 146]
const FOOD = '#dfa23c'
const FAULT = '#e2705c'
const STACK_LINES = 4

/** The title bar's × closes the game. The area is wider than the sign, for fingers. */
export const isCloseButton = ({ x, y }) => x >= WIDTH - 42 && x <= WIDTH && y >= 0 && y <= 36

const cellCentre = ([x, y]) => [BOARD.x + (x + 0.5) * CELL, BOARD.y + (y + 0.5) * CELL]

function drawBoard(context) {
  context.fillStyle = 'rgba(121,190,145,.13)'
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.columns; x += 1) {
      const [centreX, centreY] = cellCentre([x, y])
      context.fillRect(centreX - 0.5, centreY - 0.5, 1, 1)
    }
  }
  context.strokeStyle = 'rgba(121,190,145,.5)'
  context.lineWidth = 1
  context.strokeRect(BOARD.x - 1.5, BOARD.y - 1.5, BOARD.width + 3, BOARD.height + 3)
}

/** The stack to eat, with its name on whichever side has room. */
function drawFood(context, { cell, stack }) {
  const [x, y] = cellCentre(cell)
  context.save()
  context.fillStyle = FOOD
  context.shadowColor = FOOD
  context.shadowBlur = 10
  context.fillRect(x - 3.5, y - 3.5, 7, 7)
  context.shadowBlur = 0
  context.globalAlpha = 0.8
  context.font = SMALL_FONT
  const onLeft = x + 8 + context.measureText(stack).width > BOARD.x + BOARD.width
  context.textAlign = onLeft ? 'right' : 'left'
  context.fillText(stack, onLeft ? x - 7 : x + 7, y + 3)
  context.restore()
}

/** One continuous body that fades towards the tail, then the head with its eyes. */
function drawSnake(context, { snake, direction }) {
  context.save()
  context.lineCap = 'round'
  context.shadowColor = 'rgba(108,220,122,.5)'
  context.shadowBlur = 5
  for (let index = snake.length - 1; index > 0; index -= 1) {
    const fade = 1 - (0.55 * index) / snake.length
    context.strokeStyle = `rgb(${GREEN.map((channel) => Math.round(channel * fade)).join(',')})`
    context.lineWidth = 7.5 - (2 * index) / snake.length
    context.beginPath()
    context.moveTo(...cellCentre(snake[index]))
    context.lineTo(...cellCentre(snake[index - 1]))
    context.stroke()
  }
  const [x, y] = cellCentre(snake[0])
  const [aheadX, aheadY] = DIRECTIONS[direction]
  context.fillStyle = '#b6ecb9'
  context.beginPath()
  context.arc(x, y, 4.8, 0, Math.PI * 2)
  context.fill()
  context.shadowBlur = 0
  context.fillStyle = '#030705'
  for (const side of [-1, 1]) {
    context.beginPath()
    context.arc(x + aheadX * 1.6 + aheadY * side * 2, y + aheadY * 1.6 + aheadX * side * 2, 1, 0, Math.PI * 2)
    context.fill()
  }
  context.restore()
}

/** Comma-separated names wrapped to `width`; a list that does not fit ends with how many are left. */
function wrapNames(context, names, width) {
  const lines = ['']
  for (const [index, name] of names.entries()) {
    const part = index < names.length - 1 ? `${name}, ` : name
    if (lines.at(-1) && context.measureText(lines.at(-1) + part).width > width) {
      if (lines.length === STACK_LINES) {
        lines[STACK_LINES - 1] += `+${names.length - index}`
        break
      }
      lines.push('')
    }
    lines[lines.length - 1] += part
  }
  return lines
}

function drawPanel(context, rows) {
  const height = rows.reduce((sum, { gap = 13 }) => sum + gap, 0) + 12
  const width = BOARD.width - 24
  const x = (WIDTH - width) / 2
  const top = BOARD.y + (BOARD.height - height) / 2
  context.fillStyle = 'rgba(3,7,5,.92)'
  context.fillRect(x, top, width, height)
  context.strokeStyle = 'rgba(121,190,145,.4)'
  context.strokeRect(x + 0.5, top + 0.5, width - 1, height - 1)
  context.textAlign = 'center'
  let y = top + 3
  for (const { text, color, font = FONT, gap = 13 } of rows) {
    y += gap
    context.font = font
    context.fillStyle = color
    context.fillText(text, WIDTH / 2, y)
  }
  context.textAlign = 'left'
}

/** `labels`: translated { score, best, hint, again }, the first two already with their numbers. */
export function drawSnakeGame(context, { game, labels }) {
  drawGlass(context)
  drawTitleBar(context, 'snake')
  context.font = FONT
  context.fillStyle = BRIGHT
  context.fillText(labels.score, BOARD.x, 39)
  context.textAlign = 'right'
  context.fillStyle = TEXT
  context.fillText(labels.best, BOARD.x + BOARD.width, 39)
  context.textAlign = 'left'

  drawBoard(context)
  if (game.food) drawFood(context, game.food)
  drawSnake(context, game)

  context.font = SMALL_FONT
  context.fillStyle = '#87958a'
  context.textAlign = 'center'
  context.fillText(game.phase === 'over' ? labels.again : labels.hint, WIDTH / 2, HEIGHT - 12)
  context.textAlign = 'left'

  if (game.phase === 'over') {
    const names = game.eaten.length ? wrapNames(context, game.eaten, BOARD.width - 48) : []
    drawPanel(context, [
      { text: 'Segmentation fault (core dumped)', color: FAULT, gap: 15 },
      { text: labels.score, color: BRIGHT, gap: 17 },
      ...names.map((text, index) => ({ text, color: FOOD, font: SMALL_FONT, gap: index === 0 ? 16 : 12 })),
    ])
  }
}
