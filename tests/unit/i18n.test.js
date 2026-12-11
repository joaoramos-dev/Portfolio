import { describe, expect, it } from 'vitest'
import {
  createTranslator,
  DEFAULT_LANGUAGE,
  diffKeys,
  DICTIONARIES,
  flattenKeys,
  getLanguage,
  readStoredLanguage,
  storeLanguage,
} from '../../src/i18n/index.js'

const lookup = (dictionary, key) => key.split('.').reduce((node, part) => node?.[part], dictionary)

describe('dictionaries', () => {
  it('pt-BR and en define exactly the same keys', () => {
    expect(diffKeys(DICTIONARIES['pt-BR'], DICTIONARIES.en)).toEqual({ missing: [], extra: [] })
  })

  it('every leaf has the same kind (string vs list) and no empty strings in both languages', () => {
    for (const key of flattenKeys(DICTIONARIES['pt-BR'])) {
      const pt = lookup(DICTIONARIES['pt-BR'], key)
      const en = lookup(DICTIONARIES.en, key)
      expect(Array.isArray(en), key).toBe(Array.isArray(pt))
      for (const value of [pt, en].flat()) expect(String(value).trim(), key).not.toBe('')
    }
  })

  it('placeholders match between languages', () => {
    const placeholders = (value) => [...String(value).matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort()
    for (const key of flattenKeys(DICTIONARIES['pt-BR'])) {
      expect(placeholders(lookup(DICTIONARIES.en, key)), key).toEqual(placeholders(lookup(DICTIONARIES['pt-BR'], key)))
    }
  })
})

describe('createTranslator', () => {
  it('fills {placeholders} and leaves unknown ones untouched', () => {
    const t = createTranslator('en')
    expect(t('terminal.commandNotFound', { command: 'ls' })).toMatch(/^ls: command not found/)
    expect(t('terminal.commandNotFound')).toContain('{command}')
  })

  it('falls back to the default language, then to the key', () => {
    expect(createTranslator('fr')('terminal.inputLabel')).toBe(createTranslator(DEFAULT_LANGUAGE)('terminal.inputLabel'))
    expect(createTranslator('en')('no.such.key')).toBe('no.such.key')
  })
})

const memoryStorage = (initial = {}) => {
  const values = { ...initial }
  return { getItem: (key) => values[key] ?? null, setItem: (key, value) => (values[key] = String(value)) }
}

describe('getLanguage', () => {
  const empty = memoryStorage()

  it('follows the first preferred language that is Portuguese or English', () => {
    expect(getLanguage({ languages: ['en-US'] }, empty)).toBe('en')
    expect(getLanguage({ languages: ['de-DE', 'EN-gb'] }, empty)).toBe('en')
    expect(getLanguage({ languages: ['pt-BR', 'en-US'] }, empty)).toBe('pt-BR')
    expect(getLanguage({ languages: ['fr', 'pt-PT', 'en'] }, empty)).toBe('pt-BR')
  })

  it('defaults to Brazilian Portuguese otherwise', () => {
    expect(getLanguage({ languages: ['pt-PT'] }, empty)).toBe('pt-BR')
    expect(getLanguage({ language: 'fr' }, empty)).toBe('pt-BR')
    expect(getLanguage({}, empty)).toBe('pt-BR')
  })

  it('prefers the stored choice of the language switch', () => {
    const storage = memoryStorage()
    storeLanguage('en', storage)
    expect(readStoredLanguage(storage)).toBe('en')
    expect(getLanguage({ languages: ['pt-BR'] }, storage)).toBe('en')
  })

  it('ignores unknown stored values and unavailable storage', () => {
    expect(getLanguage({ languages: ['en'] }, memoryStorage({ 'portfolio:language': 'toString' }))).toBe('en')
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(() => storeLanguage('en', blocked)).not.toThrow()
    expect(getLanguage({ languages: ['en'] }, blocked)).toBe('en')
  })
})
