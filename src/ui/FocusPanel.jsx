import MURAL from '../data/mural.json'
import { useT } from '../i18n/index.js'
import { BOARD_STEP } from '../lib/muralSteps.js'
import { useScene } from '../scene/SceneContext.js'

const pad = (value) => String(value).padStart(2, '0')

/**
 * Mural scroll-through HUD: an animated mouse (a swipe chevron on touch screens) centred at
 * the bottom of the screen, with the paper counter under it. Steps change by wheel, swipe and
 * the arrow, Page, Home and End keys; a live region announces each paper to screen readers.
 */
function MuralScrollHud() {
  const { muralStep } = useScene()
  const t = useT()
  const total = MURAL.papers.length
  const paper = muralStep === BOARD_STEP ? null : MURAL.papers[muralStep]
  const label = paper ? t(`mural.papers.${paper.id}.label`) : t('mural.board')
  return (
    <>
      <div className="mural-scroll" aria-hidden="true">
        <span className="mural-scroll-mouse" />
        <span className="mural-scroll-swipe" />
        <span className="mural-scroll-count">
          {paper ? (
            t('mural.counter', { current: pad(muralStep + 1), total: pad(total) })
          ) : (
            <>
              <span className="mural-scroll-wheel-word">{t('mural.hintShort')}</span>
              <span className="mural-scroll-swipe-word">{t('mural.hintSwipe')}</span>
            </>
          )}
        </span>
      </div>
      <p className="sr-only mural-announce" aria-live="polite">
        {paper ? t('mural.step', { current: muralStep + 1, total, label }) : `${label}. ${t('mural.hint')}, ${t('mural.hintKeys')}`}
      </p>
    </>
  )
}

/**
 * Caption for the focused object. The way back lives in the bottom HUD (SceneNav). On the mural
 * the papers carry the content, so its title stays for screen readers only, next to the scroll cue.
 */
export default function FocusPanel() {
  const { focus } = useScene()
  const t = useT()
  if (focus === 'overview') return null
  if (focus === 'mural') {
    return (
      <>
        <aside className="focus-panel sr-only">
          <h2>{t('focus.mural.title')}</h2>
        </aside>
        <MuralScrollHud />
      </>
    )
  }
  return (
    <aside className="focus-panel" aria-live="polite">
      <span className="focus-kicker">{t('focus.kicker')}</span>
      <h2>{t(`focus.${focus}.title`)}</h2>
      <p>{t(`focus.${focus}.text`)}</p>
    </aside>
  )
}
