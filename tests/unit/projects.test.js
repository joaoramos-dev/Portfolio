import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isSafeExternalUrl } from '../../src/lib/links.js'

const SAMPLE = [
  { name: 'Portfolio', url: 'https://github.com/joaoramos-dev/Portfolio', description: null, language: 'JavaScript', stars: 0 },
]

describe('fetchPortfolioProjects', () => {
  let fetchPortfolioProjects

  beforeEach(async () => {
    vi.resetModules() // fresh module-level cache for each test
    ;({ fetchPortfolioProjects } = await import('../../src/lib/github/projects.js'))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('loads data/projects.json from the site base without the HTTP cache', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(SAMPLE)))
    vi.stubGlobal('fetch', fetch)
    await expect(fetchPortfolioProjects()).resolves.toEqual(SAMPLE)
    expect(fetch).toHaveBeenCalledWith('/data/projects.json', expect.objectContaining({ cache: 'no-store' }))
  })

  it('caches the list for a minute', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn(async () => new Response(JSON.stringify(SAMPLE)))
    vi.stubGlobal('fetch', fetch)
    await fetchPortfolioProjects()
    await fetchPortfolioProjects()
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(61_000)
    await fetchPortfolioProjects()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('rejects with the HTTP status on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('missing', { status: 404 })),
    )
    await expect(fetchPortfolioProjects()).rejects.toThrow('404')
  })
})

describe('public/data/projects.json', () => {
  const projects = JSON.parse(readFileSync(new URL('../../public/data/projects.json', import.meta.url), 'utf8'))

  it('has the shape the terminal expects', () => {
    expect(Array.isArray(projects)).toBe(true)
    for (const project of projects) {
      expect(project).toEqual({
        name: expect.any(String),
        url: expect.any(String),
        description: expect.toSatisfy((value) => value === null || typeof value === 'string'),
        language: expect.toSatisfy((value) => value === null || typeof value === 'string'),
        stars: expect.any(Number),
      })
    }
  })

  it('only contains https GitHub links', () => {
    for (const { url } of projects) {
      expect(isSafeExternalUrl(url)).toBe(true)
      expect(new URL(url).hostname).toBe('github.com')
    }
  })
})
