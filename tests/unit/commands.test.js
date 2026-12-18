import { describe, expect, it, vi } from 'vitest'
import { COMMANDS, completeCommand, executeCommand, parseCommandLine } from '../../src/terminal/commands.js'
import { CONTACT_LINKS, GITHUB_USERNAME, PROFILE } from '../../src/data/profile.js'
import { createTranslator } from '../../src/i18n/index.js'

const STATS = { age: 25, repositories: 9, commits: 1284, stars: null, linesAdded: 42914 }

function makeContext(language = 'en', overrides = {}) {
  return {
    t: createTranslator(language),
    language,
    fetchProjects: vi.fn(async () => []),
    fetchStats: vi.fn(async () => STATS),
    ...overrides,
  }
}

const texts = (entries) => entries.map((entry) => entry.text)

describe('help', () => {
  it('lists every public command, in registry order, then hints at the hidden one', () => {
    const context = makeContext()
    const { entries } = executeCommand('help', context)
    const listed = COMMANDS.filter(({ hidden }) => !hidden)
    expect(entries).toHaveLength(listed.length + 1)
    expect(entries.at(-1).text).toBe(context.t('terminal.helpHint'))
    expect(texts(entries)).not.toContain('snake')
    listed.forEach((command, index) => expect(entries[index].text.split(' ')[0]).toBe(command.name))
  })

  it('shows the full usage for commands that need arguments', () => {
    expect(texts(executeCommand('help', makeContext()).entries)).toContain(`stats --user ${GITHUB_USERNAME}`)
  })

  it('makes every listed usage runnable with a tap, and the usage runs as listed', () => {
    const context = makeContext()
    const { entries } = executeCommand('help', context)
    const usages = entries.slice(0, -1)
    usages.forEach((entry) => expect(entry).toEqual({ type: 'run', text: entry.text, command: entry.text }))
    for (const { command } of usages) {
      const result = executeCommand(command, context)
      // A known command, with the arguments it needs: neither "not found" nor its usage line.
      const first = result.entries?.[0] ?? result.loading
      expect(first.text ?? first.label, command).not.toMatch(/not found|usage/i)
    }
    expect(entries.at(-1).type).toBe('output')
  })
})

describe('dispatch', () => {
  it('reports unknown commands with the typed verb, in the current language', () => {
    expect(texts(executeCommand('sudo rm -rf /', makeContext('en')).entries)).toEqual([
      'sudo: command not found. Type help to see the available options.',
    ])
    expect(executeCommand('nope', makeContext('pt-BR')).entries[0].text).toMatch(/^nope: comando não encontrado/)
  })

  it('is case-insensitive and ignores surrounding whitespace and trailing backslashes', () => {
    expect(executeCommand('  WhoAmI  ', makeContext()).entries).toEqual([{ type: 'output', text: PROFILE.fullName }])
    expect(executeCommand('whoami\\', makeContext()).line).toBe('whoami')
  })

  it('returns null for an empty line', () => {
    expect(executeCommand('   ', makeContext())).toBeNull()
    expect(parseCommandLine('')).toBeNull()
  })

  it('splits arguments on any whitespace', () => {
    expect(parseCommandLine(' stats   --user\tx ')).toEqual({ line: 'stats   --user\tx', verb: 'stats', args: ['--user', 'x'] })
  })
})

describe('Tab completion', () => {
  it('completes a prefix to the first matching usage', () => {
    expect(completeCommand('wh')).toBe('whoami')
    expect(completeCommand('what')).toBe('whatido')
    expect(completeCommand('st')).toBe(`stats --user ${GITHUB_USERNAME}`)
  })

  it('is case-insensitive', () => {
    expect(completeCommand('PRO')).toBe('projects')
  })

  it('returns null when nothing matches', () => {
    expect(completeCommand('zz')).toBeNull()
  })
})

describe('snake', () => {
  it('opens the game, but Tab does not give it away', () => {
    const openProgram = vi.fn()
    const { entries } = executeCommand('snake', makeContext('en', { openProgram }))
    expect(openProgram).toHaveBeenCalledWith('snake')
    expect(entries).toHaveLength(1)
    expect(completeCommand('sn')).toBeNull()
  })
})

describe('contact', () => {
  it('lists email, GitHub and LinkedIn links and never a phone number', () => {
    const { entries } = executeCommand('contact', makeContext())
    expect(entries.map((entry) => entry.href)).toEqual([CONTACT_LINKS.email.href, CONTACT_LINKS.github.href, CONTACT_LINKS.linkedin.href])
    expect(entries.every((entry) => entry.type === 'link')).toBe(true)
    expect(entries.some((entry) => entry.href.startsWith('tel:'))).toBe(false)
    expect(JSON.stringify(entries)).not.toMatch(/\+?\d[\d\s().-]{8,}\d/)
  })
})

describe('stats', () => {
  it('requires the profile user and shows the usage otherwise', () => {
    const context = makeContext()
    expect(executeCommand('stats', context).entries[0].text).toContain(`stats --user ${GITHUB_USERNAME}`)
    expect(executeCommand('stats --user someone-else', context).entries).toHaveLength(1)
    expect(context.fetchStats).not.toHaveBeenCalled()
  })

  it('shows a loading entry, then formatted metrics', async () => {
    const result = executeCommand(`stats --user ${GITHUB_USERNAME}`, makeContext('en'))
    expect(result.loading.type).toBe('output')
    const lines = texts(await result.pending)
    expect(lines).toContain('Commits: 1,284')
    expect(lines).toContain('Lines added: 42,914')
    expect(lines.some((line) => line.startsWith('Stars:') && !/\d/.test(line))).toBe(true)
  })

  it('formats numbers for pt-BR', async () => {
    const lines = texts(await executeCommand(`stats --user ${GITHUB_USERNAME}`, makeContext('pt-BR')).pending)
    expect(lines.some((line) => line.endsWith('42.914'))).toBe(true)
  })

  it('turns a failed fetch into an error line instead of rejecting', async () => {
    const context = makeContext('en', { fetchStats: async () => Promise.reject(new Error('offline')) })
    const entries = await executeCommand(`stats --user ${GITHUB_USERNAME}`, context).pending
    expect(entries).toEqual([{ type: 'output', text: context.t('terminal.stats.error') }])
  })
})

describe('projects', () => {
  it('lists projects and only links https URLs', async () => {
    const fetchProjects = async () => [
      { name: 'safe', url: 'https://github.com/joaoramos-dev/safe' },
      { name: 'script', url: 'javascript:alert(1)' },
      { name: 'plain', url: 'http://example.com' },
    ]
    const entries = await executeCommand('projects', makeContext('en', { fetchProjects })).pending
    expect(entries).toEqual([
      { type: 'project', name: 'safe', href: 'https://github.com/joaoramos-dev/safe' },
      { type: 'project', name: 'script', href: undefined },
      { type: 'project', name: 'plain', href: undefined },
    ])
  })

  it('shows a message for an empty list and for a failed fetch', async () => {
    const t = createTranslator('en')
    expect(await executeCommand('projects', makeContext('en')).pending).toEqual([{ type: 'output', text: t('terminal.projects.empty') }])
    const failing = makeContext('en', { fetchProjects: async () => Promise.reject(new Error('404')) })
    expect(await executeCommand('projects', failing).pending).toEqual([{ type: 'output', text: t('terminal.projects.error') }])
  })
})
