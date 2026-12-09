import { CONTACT_LINKS, PROFILE } from '../data/profile.js'
import { useLanguage, useT } from '../i18n/index.js'
import { externalLinkProps } from '../lib/links.js'

const LINKS = [CONTACT_LINKS.github, CONTACT_LINKS.linkedin, CONTACT_LINKS.email]

/**
 * Plain HTML version of the portfolio, shown when the 3D scene cannot run.
 * reason: 'unsupported' (no WebGL) | 'error' (render failure) | 'context-lost'.
 */
export default function StaticFallback({ reason = 'error' }) {
  const t = useT()
  const language = useLanguage()
  const reasons = t('fallback.reasons')
  const canRetry = reason !== 'unsupported'
  return (
    <section className="static-fallback" aria-labelledby="static-fallback-name">
      <div className="static-fallback__card">
        <p className="static-fallback__notice" role="status">
          {reasons[reason] || reasons.error}
        </p>
        <h1 id="static-fallback-name">{PROFILE.name}</h1>
        <p className="static-fallback__role">{PROFILE.role[language]}</p>
        <p className="static-fallback__bio">{PROFILE.bio[language]}</p>
        <h2>{t('fallback.links')}</h2>
        <ul>
          {LINKS.map((link) => (
            <li key={link.href}>
              <span>{link.label}</span>{' '}
              <a href={link.href} {...externalLinkProps(link.href)}>
                {link.text}
              </a>
            </li>
          ))}
        </ul>
        {canRetry && (
          <button type="button" onClick={() => window.location.reload()}>
            {t('fallback.retry')}
          </button>
        )}
      </div>
    </section>
  )
}
