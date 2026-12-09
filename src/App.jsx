import { useCallback, useEffect, useState } from 'react'
import { createTranslator, getLanguage, LanguageProvider } from './i18n/index.js'
import { isWebGLAvailable } from './lib/webgl.js'
import Experience from './scene/Experience.jsx'
import ErrorBoundary from './ui/ErrorBoundary.jsx'
import StaticFallback from './ui/StaticFallback.jsx'

/** Picks the 3D experience or the static fallback (no WebGL, render error, lost GPU context). */
export default function App() {
  const [language] = useState(() => getLanguage())
  // 'unsupported' | 'context-lost' | null. Render errors are handled by the ErrorBoundary.
  const [failure, setFailure] = useState(() => (isWebGLAvailable() ? null : 'unsupported'))
  const handleContextLost = useCallback(() => setFailure('context-lost'), [])

  useEffect(() => {
    // index.html ships the pt-BR defaults for crawlers; switch them for English visitors.
    const t = createTranslator(language)
    document.documentElement.lang = language
    document.title = t('meta.title')
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'))
  }, [language])

  return (
    <LanguageProvider language={language}>
      <main className="experience">
        {failure ? (
          <StaticFallback reason={failure} />
        ) : (
          <ErrorBoundary label="Experience" fallback={<StaticFallback reason="error" />}>
            <Experience onContextLost={handleContextLost} />
          </ErrorBoundary>
        )}
      </main>
    </LanguageProvider>
  )
}
