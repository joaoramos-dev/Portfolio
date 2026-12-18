import { FOCUS_TARGETS } from '../config/scene.js'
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
  // muralPaper, not the step: both halves of a wide paper on a phone count as one paper.
  const { muralPaper } = useScene()
  const t = useT()
  const total = MURAL.papers.length
  const paper = muralPaper === BOARD_STEP ? null : MURAL.papers[muralPaper]
  const label = paper ? t(`mural.papers.${paper.id}.label`) : t('mural.board')
  return (
    <>
      <div className="mural-scroll" aria-hidden="true">
        <span className="mural-scroll-mouse" />
        <span className="mural-scroll-swipe" />
        <span className="mural-scroll-count">
          {paper ? (
            t('mural.counter', { current: pad(muralPaper + 1), total: pad(total) })
          ) : (
            <>
              <span className="mural-scroll-wheel-word">{t('mural.hintShort')}</span>
              <span className="mural-scroll-swipe-word">{t('mural.hintSwipe')}</span>
            </>
          )}
        </span>
      </div>
      <p className="sr-only mural-announce" aria-live="polite">
        {paper ? t('mural.step', { current: muralPaper + 1, total, label }) : `${label}. ${t('mural.hint')}, ${t('mural.hintKeys')}`}
      </p>
    </>
  )
}

/**
 * The focused object's title and hint, for screen readers only: on screen the object speaks
 * for itself and the bottom HUD (SceneNav) names the view. The mural adds its scroll cue.
 */
export default function FocusPanel() {
  const { focus } = useScene()
  const t = useT()
  if (!FOCUS_TARGETS.includes(focus)) return null
  return (
    <>
      <aside className="focus-panel sr-only" aria-live="polite">
        <h2>{t(`focus.${focus}.title`)}</h2>
        {focus !== 'mural' && <p>{t(`focus.${focus}.text`)}</p>}
      </aside>
      {focus === 'mural' && <MuralScrollHud />}
    </>
  )
}
