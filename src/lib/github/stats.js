import { GITHUB_USERNAME } from '../../data/profile.js'

/** Profile card regenerated hourly by a GitHub Actions workflow in the profile repository (GitHub often starts scheduled runs late). */
export const PROFILE_STATS_URL = `https://raw.githubusercontent.com/${GITHUB_USERNAME}/${GITHUB_USERNAME}/main/assets/profile.svg`
const CACHE_MS = 5 * 60_000

/** Label of each metric in the SVG, by result key. */
const METRIC_LABELS = {
  age: 'AGE',
  repositories: 'REPOSITORIES',
  commits: 'COMMITS',
  stars: 'STARS',
  linesAdded: 'LINES ADDED',
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodeEntities = (text) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, entity) => {
    if (entity[0] !== '#') return ENTITIES[entity.toLowerCase()] ?? match
    const codePoint = entity[1].toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return String.fromCodePoint(codePoint)
  })

/** Trimmed text content of every <text> element (nested <tspan>s included), in document order. */
export function extractSvgTexts(svgText) {
  return [...svgText.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, inner]) => decodeEntities(inner.replace(/<[^>]*>/g, '')).trim())
}

/**
 * Reads the profile metrics from the SVG card. Each value is the first number (or '-',
 * meaning not available) after its label. Pure: safe to unit-test in Node.
 * Returns { age, repositories, commits, stars, linesAdded } with numbers or null.
 */
export function parseProfileStats(svgText) {
  const texts = extractSvgTexts(svgText)
  const readMetric = (label) => {
    const labelIndex = texts.indexOf(label)
    const value = labelIndex < 0 ? undefined : texts.slice(labelIndex + 1).find((text) => text === '-' || /^\d[\d,]*$/.test(text))
    if (value === undefined) throw new Error(`Metric ${label} not found in the profile card`)
    return value === '-' ? null : Number(value.replaceAll(',', ''))
  }
  return Object.fromEntries(Object.entries(METRIC_LABELS).map(([key, label]) => [key, readMetric(label)]))
}

let cache = { fetchedAt: 0, data: null }

/** Latest profile metrics (see parseProfileStats), cached for five minutes. */
export async function fetchProfileStats({ signal } = {}) {
  if (cache.data && Date.now() - cache.fetchedAt < CACHE_MS) return cache.data
  const response = await fetch(`${PROFILE_STATS_URL}?v=${Date.now()}`, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`GitHub responded with ${response.status}`)
  const stats = parseProfileStats(await response.text())
  cache = { fetchedAt: Date.now(), data: stats }
  return stats
}
