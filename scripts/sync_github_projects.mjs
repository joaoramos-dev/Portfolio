#!/usr/bin/env node
// Refreshes public/data/projects.json with the owner's public, non-fork GitHub
// repositories (most recently pushed first). The build does not run it: it ships the
// committed projects.json, which this script (or the sync workflow) keeps current.
//
// Inputs:  GitHub REST API (/users/<owner>/repos)
// Output:  public/data/projects.json (versioned)
//
// - Username: GITHUB_REPOSITORY_OWNER (set by GitHub Actions), else the portfolio
//   owner.
// - GITHUB_TOKEN (optional) raises the API rate limit.
// - If the API is unreachable the existing manifest is kept (with a warning), unless
//   REQUIRE_GITHUB_SYNC=1 or there is no manifest yet; then the script fails.
//
// Usage: npm run sync:projects
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { runMain } from './lib/cli.mjs'
import { fromRoot } from './lib/paths.mjs'

const username = process.env.GITHUB_REPOSITORY_OWNER || 'joaoramos-dev'
const manifestPath = fromRoot('public', 'data', 'projects.json')
const apiUrl = `https://api.github.com/users/${username}/repos?type=owner&per_page=100&sort=updated`
const headers = {
  Accept: 'application/vnd.github+json',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
}

async function fetchProjects() {
  const repositories = []
  for (let page = 1; ; page += 1) {
    const response = await fetch(`${apiUrl}&page=${page}`, { headers })
    if (!response.ok) throw new Error(`GitHub API responded with HTTP ${response.status}`)
    const currentPage = await response.json()
    if (!Array.isArray(currentPage)) throw new Error('GitHub API response is not a list of repositories')
    repositories.push(...currentPage)
    if (currentPage.length < 100) break
  }

  return repositories
    .filter((repo) => repo.fork === false && repo.private === false)
    .sort((a, b) => new Date(b.pushed_at || b.updated_at) - new Date(a.pushed_at || a.updated_at))
    .map((repo) => ({
      name: repo.name,
      url: repo.html_url,
      description: repo.description,
      language: repo.language,
      stars: repo.stargazers_count,
    }))
}

async function main() {
  try {
    const projects = await fetchProjects()
    mkdirSync(dirname(manifestPath), { recursive: true })
    const temporaryPath = resolve(dirname(manifestPath), 'projects.json.tmp')
    writeFileSync(temporaryPath, `${JSON.stringify(projects, null, 2)}\n`, 'utf8')
    renameSync(temporaryPath, manifestPath)
    console.log(`Synced ${projects.length} public GitHub projects for ${username}.`)
  } catch (error) {
    if (process.env.REQUIRE_GITHUB_SYNC === '1' || !existsSync(manifestPath)) throw error
    const fallback = JSON.parse(readFileSync(manifestPath, 'utf8'))
    console.warn(`Could not refresh GitHub projects (${error.message}); keeping the existing list (${fallback.length}).`)
  }
}

runMain(import.meta.url, main)
