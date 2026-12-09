import { describe, expect, it } from 'vitest'
import { externalLinkProps, isContactUrl, isSafeExternalUrl } from '../../src/lib/links.js'

describe('isSafeExternalUrl', () => {
  it.each(['https://github.com/joaoramos-dev', 'https://example.com/a?b=1#c'])('accepts %s', (href) => {
    expect(isSafeExternalUrl(href)).toBe(true)
  })

  it.each([
    'http://example.com',
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'mailto:someone@example.com',
    '//example.com',
    '/relative/path',
    '',
    null,
    undefined,
    42,
  ])('rejects %s', (href) => {
    expect(isSafeExternalUrl(href)).toBe(false)
  })
})

describe('isContactUrl', () => {
  it('accepts mailto: and tel:', () => {
    expect(isContactUrl('mailto:someone@example.com')).toBe(true)
    expect(isContactUrl('tel:+5521999999999')).toBe(true)
  })

  it('rejects web and script URLs', () => {
    expect(isContactUrl('https://example.com')).toBe(false)
    expect(isContactUrl('javascript:alert(1)')).toBe(false)
    expect(isContactUrl('not a url')).toBe(false)
  })
})

describe('externalLinkProps', () => {
  it('opens https links in a new tab without an opener', () => {
    expect(externalLinkProps('https://example.com')).toEqual({ target: '_blank', rel: 'noopener noreferrer' })
  })

  it('adds nothing for other links', () => {
    expect(externalLinkProps('mailto:someone@example.com')).toEqual({})
    expect(externalLinkProps('javascript:alert(1)')).toEqual({})
  })
})
