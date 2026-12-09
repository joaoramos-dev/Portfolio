// Guards for hrefs that come from data files (e.g. public/data/projects.json) before
// they reach window.open / location.href.

function parseUrl(href) {
  if (typeof href !== 'string') return null
  try {
    return new URL(href)
  } catch {
    return null
  }
}

/** True for absolute https: URLs (project links, profiles). */
export function isSafeExternalUrl(href) {
  return parseUrl(href)?.protocol === 'https:'
}

/** True for mailto:/tel: contact links. */
export function isContactUrl(href) {
  const protocol = parseUrl(href)?.protocol
  return protocol === 'mailto:' || protocol === 'tel:'
}

/** Opens a validated link; anything else is ignored. Returns whether it was opened. */
export function openSafeLink(href) {
  if (isContactUrl(href)) {
    window.location.href = href
    return true
  }
  if (isSafeExternalUrl(href)) {
    window.open(href, '_blank', 'noopener,noreferrer')
    return true
  }
  return false
}

/** Extra <a> attributes for a link: external https links open in a new tab without an opener. */
export function externalLinkProps(href) {
  return isSafeExternalUrl(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}
}
