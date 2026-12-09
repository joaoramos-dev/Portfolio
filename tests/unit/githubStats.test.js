import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { extractSvgTexts, parseProfileStats } from '../../src/lib/github/stats.js'

const fixture = readFileSync(new URL('../fixtures/profile-card.svg', import.meta.url), 'utf8')

describe('extractSvgTexts', () => {
  it('returns trimmed <text> contents in order, flattening <tspan> and decoding entities', () => {
    const texts = extractSvgTexts(fixture)
    expect(texts[0]).toBe('João Ramos & friends')
    expect(texts).toContain('1,284')
    expect(texts.indexOf('AGE')).toBeLessThan(texts.indexOf('REPOSITORIES'))
  })

  it('ignores markup outside <text> elements (title, style)', () => {
    expect(extractSvgTexts(fixture)).not.toContain('GitHub profile card')
  })

  it('decodes hex and named entities', () => {
    expect(extractSvgTexts('<text>&#x3C;a&gt; &quot;b&quot; &unknown;</text>')).toEqual(['<a> "b" &unknown;'])
  })
})

describe('parseProfileStats', () => {
  it('reads every metric from a realistic card', () => {
    expect(parseProfileStats(fixture)).toEqual({
      age: 25,
      repositories: 9,
      commits: 1284,
      stars: null, // '-' means not available
      linesAdded: 42914, // skips the non-numeric caption between label and value
    })
  })

  it('throws a descriptive error when a metric is missing', () => {
    const withoutStars = fixture.replace('<text class="label">STARS</text>', '')
    expect(() => parseProfileStats(withoutStars)).toThrow(/STARS/)
  })

  it('throws when a label has no numeric value after it', () => {
    expect(() => parseProfileStats('<text>AGE</text><text>n/a</text>')).toThrow(/AGE/)
  })
})
