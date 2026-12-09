import { describe, expect, it } from 'vitest'
import { assetUrl, createAssetUrls, MODEL_PATHS, PRELOADED_MODEL_PATHS, PROJECTS_DATA_PATH } from '../../src/config/assetManifest.js'

describe('assetUrl', () => {
  it('uses the content-hash revision when one is known', () => {
    expect(assetUrl(MODEL_PATHS.room, { revisions: { [MODEL_PATHS.room]: 'abc123' } })).toBe(`/${MODEL_PATHS.room}?v=abc123`)
  })

  it('falls back to the manual revision for models without a hash', () => {
    expect(assetUrl(MODEL_PATHS.crt)).toMatch(new RegExp(`^/${MODEL_PATHS.crt}\\?v=.+`))
  })

  it('adds no query string for assets without any revision', () => {
    expect(assetUrl(PROJECTS_DATA_PATH)).toBe(`/${PROJECTS_DATA_PATH}`)
  })

  it('prefixes the deploy base and encodes the revision', () => {
    expect(assetUrl('x/y.bin', { base: '/Portfolio/', revisions: { 'x/y.bin': 'a b&c' } })).toBe('/Portfolio/x/y.bin?v=a%20b%26c')
  })
})

describe('createAssetUrls', () => {
  it('resolves every group against the base path', () => {
    const urls = createAssetUrls({ base: '/Portfolio/' })
    const all = [
      ...Object.values(urls.models),
      ...Object.values(urls.lightmaps),
      ...Object.values(urls.floorTextures),
      ...Object.values(urls.wallTextures),
      urls.basisTranscoder,
      urls.projectsData,
    ]
    for (const url of all) expect(url.startsWith('/Portfolio/')).toBe(true)
    expect(urls.basisTranscoder).toBe('/Portfolio/basis/')
    expect(urls.projectsData).toBe('/Portfolio/data/projects.json')
  })

  it('defaults to the root base and keeps the same revisions as assetUrl', () => {
    const revisions = { [MODEL_PATHS.lamp]: 'deadbeef' }
    expect(createAssetUrls({ revisions }).models.lamp).toBe(assetUrl(MODEL_PATHS.lamp, { revisions }))
    expect(createAssetUrls().models.lamp.startsWith('/models/')).toBe(true)
  })

  it('preloads only known models', () => {
    for (const path of PRELOADED_MODEL_PATHS) expect(Object.values(MODEL_PATHS)).toContain(path)
  })
})
