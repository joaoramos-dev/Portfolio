import { CONTACT_LINKS, PROFILE } from '../data/profile.js'
import { useLanguage, useT } from '../i18n/index.js'
import { externalLinkProps } from '../lib/links.js'

const LINKS = [CONTACT_LINKS.email, CONTACT_LINKS.github, CONTACT_LINKS.linkedin]

/**
 * Text version of what the scene shows (mural bio and skills, contact links) for screen
 * readers and crawlers. Visually hidden; it appears if keyboard focus lands on a link.
 */
export default function ScreenReaderSummary() {
  const t = useT()
  const language = useLanguage()
  return (
    <section className="sr-summary" aria-label={t('about.label')}>
      <h1>{PROFILE.name}</h1>
      <p>{PROFILE.role[language]}</p>
      <p>{PROFILE.bio[language]}</p>
      <h2>{t('about.skillsHeading')}</h2>
      <ul>
        {t('about.skills').map((skill) => (
          <li key={skill}>{skill}</li>
        ))}
      </ul>
      <h2>{t('about.contactHeading')}</h2>
      <ul>
        {LINKS.map((link) => (
          <li key={link.href}>
            {link.label}:{' '}
            <a href={link.href} {...externalLinkProps(link.href)}>
              {link.text}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
