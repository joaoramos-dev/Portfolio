import { ASSET_URLS } from '../../config/assets.js'

const CACHE_MS = 60_000
let cache = { fetchedAt: 0, data: null }

/**
 * Public repositories listed in public/data/projects.json (generated from the GitHub API by
 * scripts/sync_github_projects.mjs), cached for a minute.
 * Resolves to [{ name, url, description, language, stars }].
 */
export async function fetchPortfolioProjects({ signal } = {}) {
  if (cache.data && Date.now() - cache.fetchedAt < CACHE_MS) return cache.data
  const response = await fetch(ASSET_URLS.projectsData, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`Could not load projects (${response.status})`)
  const projects = await response.json()
  cache = { fetchedAt: Date.now(), data: projects }
  return projects
}
