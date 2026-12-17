import { describe, expect, it } from 'vitest'
import ptBR from '../../src/i18n/pt-BR.js'
import { createGame, GRID, pause, STACKS, step, stepMilliseconds, turn } from '../../src/terminal/snake.js'

const steps = (game, count) => Array.from({ length: count }).reduce((current) => step(current), game)
const start = (seed = 7) => turn(createGame(seed), 'right')
/** Puts the food right in front of the head. */
const feed = (game, stack = 'React') => ({ ...game, food: { cell: [game.snake[0][0] + 1, game.snake[0][1]], stack } })
const FAR_FOOD = { cell: [0, 0], stack: 'SQL' }

describe('snake', () => {
  it('waits for a direction, then moves one cell per step', () => {
    const game = createGame(1)
    expect(step(game)).toBe(game)
    const [x, y] = game.snake[0]
    const moved = step({ ...turn(game, 'right'), food: FAR_FOOD })
    expect(moved.snake[0]).toEqual([x + 1, y])
    expect(moved.snake).toHaveLength(game.snake.length)
  })

  it('grows and remembers the stack it ate, then serves another one on a free cell', () => {
    const game = feed(start())
    const fed = step(game)
    expect(fed.eaten).toEqual(['React'])
    expect(fed.snake).toHaveLength(game.snake.length + 1)
    expect(fed.food.stack).not.toBe('React')
    expect(fed.snake).not.toContainEqual(fed.food.cell)
  })

  it('never turns back on itself, even with two quick keys', () => {
    const game = start()
    expect(turn(game, 'left')).toBe(game)
    const corner = turn(turn(game, 'up'), 'left')
    expect(corner.turns).toEqual(['up', 'left'])
    expect(turn(turn(game, 'up'), 'down').turns).toEqual(['up'])
    expect(steps({ ...corner, food: FAR_FOOD }, 2).phase).toBe('playing')
  })

  it('ends at a wall and stays there', () => {
    const game = steps({ ...start(), food: FAR_FOOD }, GRID.columns)
    expect(game.phase).toBe('over')
    expect(game.snake[0][0]).toBe(GRID.columns - 1)
    expect(turn(game, 'up')).toBe(game)
  })

  it('ends on its own body, but may follow its own tail', () => {
    // prettier-ignore
    const square = [[5, 5], [5, 6], [4, 6], [4, 5]]
    const loop = { ...start(), snake: square, direction: 'up', turns: ['left'], food: FAR_FOOD }
    expect(step(loop).phase).toBe('playing')
    expect(step({ ...loop, snake: [...square, [3, 5]] }).phase).toBe('over')
  })

  it('holds and resumes in the same direction', () => {
    const held = pause(start())
    expect(held.phase).toBe('ready')
    expect(turn(held, 'right').phase).toBe('playing')
    expect(pause(null)).toBeNull()
  })

  it('does not repeat a stack until every one was eaten', () => {
    let game = start(3)
    for (let count = 0; count < STACKS.length; count += 1) {
      const { stack } = game.food
      expect(game.eaten).not.toContain(stack)
      // Back to the start each time: only the menu matters here.
      game = step(feed({ ...game, snake: createGame(1).snake }, stack))
    }
    expect(new Set(game.eaten).size).toBe(STACKS.length)
    expect(STACKS).toContain(game.food.stack)
  })

  it('speeds up gently, down to a playable floor', () => {
    expect(stepMilliseconds(1)).toBeLessThan(stepMilliseconds(0))
    expect(stepMilliseconds(500)).toBeGreaterThanOrEqual(70)
  })

  it('only serves stacks that are on the mural', () => {
    const papers = Object.values(ptBR.mural.papers).flatMap(({ groups = [] }) => groups.flatMap(([, list]) => list.split(' · ')))
    expect(STACKS.filter((stack) => !papers.includes(stack))).toEqual([])
    expect(new Set(STACKS).size).toBe(STACKS.length)
  })
})
