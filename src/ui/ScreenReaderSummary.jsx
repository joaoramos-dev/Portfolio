import MURAL from '../data/mural.json'
import { CONTACT_LINKS, PROFILE } from '../data/profile.js'
import { useLanguage, useT } from '../i18n/index.js'
import { externalLinkProps } from '../lib/links.js'

const LINKS = [CONTACT_LINKS.email, CONTACT_LINKS.github, CONTACT_LINKS.linkedin]

/** Text lines painted on one mural paper, in reading order ([label, value] pairs joined). */
function paperLines(copy) {
  return Object.entries(copy)
    .filter(([key]) => key !== 'label')
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .map((line) => (Array.isArray(line) ? line.map((part) => [part].flat().join(' · ')).join(': ') : line))
}

/**
 * Text version of what the scene shows (bio and skills, the text of every mural paper,
 * contact links) for screen readers and crawlers. Visually hidden; it appears if keyboard focus lands on a link.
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
      <h2>{t('mural.rail')}</h2>
      {MURAL.papers.map((paper) => {
        const copy = t(`mural.papers.${paper.id}`)
        return (
          <section key={paper.id}>
            <h3>{copy.label}</h3>
            <ul>
              {paperLines(copy).map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </section>
        )
      })}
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
