import { useLanguage, useSetLanguage, useT } from '../i18n/index.js'

// Short codes on screen; each button's accessible name is the language's own name, spoken in
// that language (lang attribute), so a visitor who can't read the current one still finds theirs.
const OPTIONS = [
  { language: 'pt-BR', code: 'PT', name: 'Português' },
  { language: 'en', code: 'EN', name: 'English' },
]

/** PT · EN switch, centred at the top of the screen. The choice is stored (i18n/index.js). */
export default function LanguageSwitch() {
  const t = useT()
  const current = useLanguage()
  const setLanguage = useSetLanguage()
  return (
    <div className="language-switch" role="group" aria-label={t('language.label')}>
      {OPTIONS.map(({ language, code, name }) => (
        <button
          key={language}
          type="button"
          lang={language}
          aria-label={name}
          aria-pressed={language === current}
          onClick={() => setLanguage(language)}
        >
          {code}
        </button>
      ))}
    </div>
  )
}
