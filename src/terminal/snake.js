// Rules of the terminal's hidden `snake` command: the snake eats João's stacks. Pure functions over
// an immutable game object (its random numbers come from the seed it carries), so they run in Node.

export const GRID = { columns: 27, rows: 17 }

/** What the snake eats. Every name is also on the mural's papers (checked by a unit test). */
// prettier-ignore
export const STACKS = [
  'C#', 'Python', 'TypeScript', 'Java', 'Delphi', 'PHP', 'SQL', 'ASP.NET Core', 'FastAPI', 'Django', 'NestJS',
  'Spring Boot', 'Keycloak', 'RabbitMQ', 'React', 'Next.js', 'Vue.js', 'Vite', 'Tailwind', 'GSAP', 'Three.js',
  'PostgreSQL', 'SQL Server', 'MongoDB', 'Redis', 'Firebird', 'Spark', 'PyTorch', 'MCP', 'A2A', 'LangChain',
  'LangGraph', 'n8n', 'RAG', 'Qdrant', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Terraform', 'Playwright', 'Grafana',
]

export const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

const START_LENGTH = 4
/** Turns remembered ahead of the next step, so a quick corner (two keys) is not lost. */
const MAX_QUEUED_TURNS = 2

const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1]

/** Linear congruential generator: the next seed, and a number in [0, 1) from it. */
const nextSeed = (seed) => (Math.imul(seed, 1664525) + 1013904223) >>> 0
const toUnit = (seed) => seed / 2 ** 32

/** Puts a stack that was not eaten yet (while there are any) on a random free cell. */
function placeFood(game) {
  const free = []
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.columns; x += 1) if (!game.snake.some((cell) => sameCell(cell, [x, y]))) free.push([x, y])
  }
  if (!free.length) return { ...game, food: null, phase: 'over' }
  const cellSeed = nextSeed(game.seed)
  const stackSeed = nextSeed(cellSeed)
  const round = game.eaten.slice(Math.floor(game.eaten.length / STACKS.length) * STACKS.length)
  const menu = STACKS.filter((stack) => !round.includes(stack))
  return {
    ...game,
    seed: stackSeed,
    food: { cell: free[Math.floor(toUnit(cellSeed) * free.length)], stack: menu[Math.floor(toUnit(stackSeed) * menu.length)] },
  }
}

/**
 * A new game:
 *   phase      'ready' (waits for a direction) | 'playing' | 'over'
 *   snake      cells [x, y], head first
 *   direction  name in DIRECTIONS; `turns` holds the ones still to take
 *   food       { cell, stack }
 *   eaten      stack names, in order; its length is the score
 */
export function createGame(seed) {
  const y = Math.floor(GRID.rows / 2)
  const headX = Math.floor(GRID.columns / 3)
  return placeFood({
    phase: 'ready',
    seed: seed >>> 0,
    snake: Array.from({ length: START_LENGTH }, (_, index) => [headX - index, y]),
    direction: 'right',
    turns: [],
    food: null,
    eaten: [],
  })
}

/** Queues a turn; the first one starts (or resumes) the game. Turning back on itself is ignored. */
export function turn(game, name) {
  if (game.phase === 'over') return game
  const heading = game.turns.at(-1) ?? game.direction
  const [x, y] = DIRECTIONS[name]
  const [headingX, headingY] = DIRECTIONS[heading]
  if (name === heading) return game.phase === 'playing' ? game : { ...game, phase: 'playing' }
  if (x + headingX === 0 && y + headingY === 0) return game
  if (game.turns.length >= MAX_QUEUED_TURNS) return game
  return { ...game, phase: 'playing', turns: [...game.turns, name] }
}

/** Holds the game until the next direction. */
export const pause = (game) => (game?.phase === 'playing' ? { ...game, phase: 'ready' } : game)

/** Moves one cell. A wall or its own body ends the game. */
export function step(game) {
  if (game.phase !== 'playing') return game
  const direction = game.turns[0] ?? game.direction
  const [x, y] = DIRECTIONS[direction]
  const head = [game.snake[0][0] + x, game.snake[0][1] + y]
  const eating = sameCell(head, game.food.cell)
  // The tail moves out of the way unless the snake grows.
  const body = eating ? game.snake : game.snake.slice(0, -1)
  const outside = head[0] < 0 || head[1] < 0 || head[0] >= GRID.columns || head[1] >= GRID.rows
  if (outside || body.some((cell) => sameCell(cell, head))) return { ...game, phase: 'over' }
  const moved = { ...game, direction, turns: game.turns.slice(1), snake: [head, ...body] }
  return eating ? placeFood({ ...moved, eaten: [...game.eaten, game.food.stack] }) : moved
}

/** Milliseconds per step: a little faster with every stack, down to a floor. */
export const stepMilliseconds = (score) => Math.max(72, 150 * 0.97 ** score)
