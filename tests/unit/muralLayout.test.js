import { describe, expect, it } from 'vitest'
import MURAL from '../../src/data/mural.json'
import { DICTIONARIES } from '../../src/i18n/index.js'

const { board, papers, thread } = MURAL
const ids = papers.map((paper) => paper.id)

/** Corners of a paper in board coordinates, after its in-plane roll. */
function corners({ size: [width, height], center: [u, v], roll }) {
  const angle = (roll * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => {
    const du = (x * width) / 2
    const dv = (y * height) / 2
    return [u + du * cos - dv * sin, v + du * sin + dv * cos]
  })
}

describe('mural layout', () => {
  it('has ten papers with unique ids', () => {
    expect(papers).toHaveLength(10)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('keeps every paper inside the usable cork area', () => {
    const [halfWidth, halfHeight] = board.usable.map((value) => value / 2)
    for (const paper of papers) {
      for (const [u, v] of corners(paper)) {
        expect(Math.abs(u), paper.id).toBeLessThanOrEqual(halfWidth)
        expect(Math.abs(v), paper.id).toBeLessThanOrEqual(halfHeight)
      }
    }
  })

  it('places pins on the paper and joins only known papers', () => {
    for (const paper of papers) {
      expect(paper.pins.length, paper.id).toBeGreaterThan(0)
      for (const pin of paper.pins) for (const value of pin) expect(Math.abs(value), paper.id).toBeLessThan(1)
    }
    for (const [from, to] of thread) {
      expect(ids).toContain(from)
      expect(ids).toContain(to)
    }
  })

  it('has text for every paper in both languages', () => {
    for (const dictionary of Object.values(DICTIONARIES)) {
      expect(Object.keys(dictionary.mural.papers).sort()).toEqual([...ids].sort())
    }
  })
})
