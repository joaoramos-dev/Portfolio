// Terminal command registry: drives `help`, Tab completion and dispatch.
// Pure (data access is injected through the context), so it can be unit-tested in Node.
import { CONTACT_LINKS, GITHUB_USERNAME, PROFILE } from '../data/profile.js'
import { isSafeExternalUrl } from '../lib/links.js'

/**
 * Transcript entries:
 *   { type: 'output', text }         plain text ('\n' splits lines)
 *   { type: 'command', text }        an echoed command line
 *   { type: 'link', label, text, href }
 *   { type: 'project', name, href }  href is omitted unless it is a safe https URL
 *   { type: 'run', text, command }   a line that runs `command` when clicked or tapped
 */
export const output = (text) => ({ type: 'output', text })
export const runnable = (text, command = text) => ({ type: 'run', text, command })

/** Stats lines for the profile metrics; null values print as unavailable. */
function formatStats(stats, { t, language }) {
  const number = new Intl.NumberFormat(language)
  const format = (value) => (value === null ? t('terminal.stats.unavailable') : number.format(value))
  const age = stats.age === null ? t('terminal.stats.ageUnavailable') : `${format(stats.age)} ${t('terminal.stats.years')}`
  return [
    output(`${t('terminal.stats.age')}: ${age}`),
    output(`${t('terminal.stats.repositories')}: ${format(stats.repositories)}`),
    output(`${t('terminal.stats.commits')}: ${format(stats.commits)}`),
    output(`${t('terminal.stats.stars')}: ${format(stats.stars)}`),
    output(`${t('terminal.stats.linesAdded')}: ${format(stats.linesAdded)}`),
    output(t('terminal.stats.updated')),
  ]
}

const usageOf = (command) => command.usage ?? command.name
const STATS_USAGE = `stats --user ${GITHUB_USERNAME}`

/**
 * Commands in `help` order. `usage` (default: name) is what help lists and Tab completes.
 * run() returns entries, or a promise of entries for slow commands, in which case
 * t(loadingKey) is shown until it settles. Promises must not reject.
 * A `hidden` command runs, but help only hints at it and Tab does not complete it.
 *
 * Context passed to run(args, context):
 *   t(key, params)    translator (src/i18n)
 *   language          'pt-BR' | 'en' (number formatting)
 *   fetchProjects()   resolves to [{ name, url }]
 *   fetchStats()      resolves to { age, repositories, commits, stars, linesAdded }
 *   openProgram(name) hands the screen to a full-screen program ('snake')
 */
export const COMMANDS = [
  {
    name: 'whoami',
    run: () => [output(PROFILE.fullName)],
  },
  {
    name: 'whatido',
    run: (args, { t }) => t('terminal.whatido').map(output),
  },
  {
    name: 'roles',
    run: (args, { t }) => t('terminal.roles').map((role) => output(`› ${role}`)),
  },
  {
    name: 'stats',
    usage: STATS_USAGE,
    loadingKey: 'terminal.stats.loading',
    run: (args, context) => {
      const userIndex = args.indexOf('--user')
      const user = userIndex >= 0 ? args[userIndex + 1] : null
      if (user !== GITHUB_USERNAME) return [output(context.t('terminal.stats.usage', { usage: STATS_USAGE }))]
      return context.fetchStats().then(
        (stats) => formatStats(stats, context),
        () => [output(context.t('terminal.stats.error'))],
      )
    },
  },
  {
    name: 'contact',
    run: () => [CONTACT_LINKS.email, CONTACT_LINKS.github, CONTACT_LINKS.linkedin].map((link) => ({ type: 'link', ...link })),
  },
  {
    name: 'projects',
    loadingKey: 'terminal.projects.loading',
    run: (args, { t, fetchProjects }) =>
      fetchProjects().then(
        (projects) =>
          projects.length
            ? projects.map((project) => ({
                type: 'project',
                name: project.name,
                // projects.json is generated from the GitHub API: only https links are clickable.
                href: isSafeExternalUrl(project.url) ? project.url : undefined,
              }))
            : [output(t('terminal.projects.empty'))],
        () => [output(t('terminal.projects.error'))],
      ),
  },
  {
    name: 'snake',
    hidden: true,
    run: (args, { t, openProgram }) => {
      openProgram('snake')
      return [output(t('terminal.snake.opened'))]
    },
  },
  {
    name: 'help',
    // Each usage runs when tapped, so a phone does not need its keyboard to explore.
    run: (args, { t }) => [...listedUsages().map((usage) => runnable(usage)), output(t('terminal.helpHint'))],
  },
]

const listedUsages = () => COMMANDS.filter(({ hidden }) => !hidden).map(usageOf)

/** First command usage that starts with the typed text (case-insensitive), or null. */
export function completeCommand(input) {
  const prefix = input.toLowerCase()
  return listedUsages().find((usage) => usage.startsWith(prefix)) ?? null
}

/** Splits a typed line into verb and arguments; null for an empty line. Trailing backslashes are dropped. */
export function parseCommandLine(input) {
  const line = input.trim().replace(/\\+$/, '')
  if (!line) return null
  const [verb, ...args] = line.split(/\s+/)
  return { line, verb, args }
}

/**
 * Runs a typed line. Returns null for an empty line, otherwise
 *   { line, entries }             synchronous result, or
 *   { line, loading, pending }    a loading entry and a promise of the final entries.
 */
export function executeCommand(input, context) {
  const parsed = parseCommandLine(input)
  if (!parsed) return null
  const { line, verb, args } = parsed
  const command = COMMANDS.find(({ name }) => name === verb.toLowerCase())
  if (!command) return { line, entries: [output(context.t('terminal.commandNotFound', { command: verb }))] }
  const result = command.run(args, context)
  if (typeof result?.then !== 'function') return { line, entries: result }
  return { line, loading: output(context.t(command.loadingKey)), pending: result }
}
