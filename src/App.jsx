import { useCallback, useEffect, useState } from 'react'
import { createTranslator, getLanguage, LanguageProvider, storeLanguage } from './i18n/index.js'
import { TERMINAL_PROMPT } from './data/profile.js'
import { getWebGLSupport } from './lib/webgl.js'
import Experience from './scene/Experience.jsx'
import ErrorBoundary from './ui/ErrorBoundary.jsx'
import LanguageSwitch from './ui/LanguageSwitch.jsx'
import StaticFallback from './ui/StaticFallback.jsx'

/**
 * Picks the 3D experience (lite when WebGL only runs in software) or the static fallback
 * (no WebGL, render error, lost GPU context).
 */
export default function App() {
  const [language, setLanguage] = useState(() => getLanguage())
  const changeLanguage = useCallback((next) => {
    storeLanguage(next)
    setLanguage(next)
  }, [])
  const [support] = useState(getWebGLSupport)
  // 'unsupported' | 'context-lost' | null. Render errors are handled by the ErrorBoundary.
  const [failure, setFailure] = useState(() => (support === 'none' ? 'unsupported' : null))
  const handleContextLost = useCallback(() => setFailure('context-lost'), [])

  useEffect(() => {
    // index.html ships the pt-BR description for crawlers; switch it for English visitors. The
    // tab title is the terminal prompt in every language.
    const t = createTranslator(language)
    document.documentElement.lang = language
    document.title = TERMINAL_PROMPT
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'))
  }, [language])

  return (
    <LanguageProvider language={language} onChange={changeLanguage}>
      <main className="experience">
        <LanguageSwitch />
        {failure ? (
          <StaticFallback reason={failure} />
        ) : (
          <ErrorBoundary label="Experience" fallback={<StaticFallback reason="error" />}>
            <Experience onContextLost={handleContextLost} lite={support === 'software'} />
          </ErrorBoundary>
        )}
      </main>
    </LanguageProvider>
  )
}
