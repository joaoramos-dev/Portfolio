import { useT } from '../i18n/index.js'
import { useScene } from '../scene/SceneContext.js'

/** Caption for the focused object, with a way back to the overview (also Esc). */
export default function FocusPanel() {
  const { focus, changeFocus } = useScene()
  const t = useT()
  if (focus === 'overview') return null
  return (
    <aside className="focus-panel" aria-live="polite">
      <div>
        <span className="focus-kicker">{t('focus.kicker')}</span>
        <h2>{t(`focus.${focus}.title`)}</h2>
        <p>{t(`focus.${focus}.text`)}</p>
      </div>
      <button type="button" onClick={() => changeFocus('overview')}>
        {t('focus.back')} <kbd>Esc</kbd>
      </button>
    </aside>
  )
}
