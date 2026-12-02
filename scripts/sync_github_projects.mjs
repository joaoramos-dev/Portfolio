import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const username = 'joaoramos-dev'
const manifestPath = fileURLToPath(new URL('../public/data/projects.json', import.meta.url))
const apiUrl = `https://api.github.com/users/${username}/repos?type=owner&per_page=100&sort=updated`
const headers = {
  Accept: 'application/vnd.github+json',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
}

async function fetchProjects() {
  const repositories = []
  for (let page = 1; ; page += 1) {
    const response = await fetch(`${apiUrl}&page=${page}`, { headers })
    if (!response.ok) throw new Error(`GitHub API respondeu com HTTP ${response.status}`)
    const currentPage = await response.json()
    if (!Array.isArray(currentPage)) throw new Error('A resposta do GitHub não contém uma lista de repositórios')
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

try {
  const projects = await fetchProjects()
  mkdirSync(dirname(manifestPath), { recursive: true })
  const temporaryPath = resolve(dirname(manifestPath), 'projects.json.tmp')
  writeFileSync(temporaryPath, `${JSON.stringify(projects, null, 2)}\n`, 'utf8')
  renameSync(temporaryPath, manifestPath)
  console.log(`Projetos públicos sincronizados: ${projects.length}`)
} catch (error) {
  if (process.env.REQUIRE_GITHUB_SYNC === '1' || !existsSync(manifestPath)) throw error
  const fallback = JSON.parse(readFileSync(manifestPath, 'utf8'))
  console.warn(`Não foi possível atualizar projetos do GitHub; usando a lista existente (${fallback.length}).`)
}
