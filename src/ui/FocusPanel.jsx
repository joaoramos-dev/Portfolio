import MURAL from '../data/mural.json'
import { useT } from '../i18n/index.js'
import { BOARD_STEP } from '../lib/muralSteps.js'
import { useScene } from '../scene/SceneContext.js'

const pad = (value) => String(value).padStart(2, '0')

/**
 * Mural scroll-through controls: which paper is on screen, a rail of dots to jump to any
 * paper (the board dot closes the loop between the last paper and the first), and the hint
 * that scrolling moves through the papers. The hint shows on the whole board only.
 */
function MuralGuide() {
  const { muralStep, goToMuralStep, cameraMoving } = useScene()
  const t = useT()
  const total = MURAL.papers.length
  const onBoard = muralStep === BOARD_STEP
  return (
    <>
      <ol className="mural-rail" aria-label={t('mural.rail')}>
        {MURAL.papers.map((paper, index) => {
          const label = t(`mural.papers.${paper.id}.label`)
          return (
            <li key={paper.id}>
              <button
                type="button"
                aria-label={t('mural.step', { current: index + 1, total, label })}
                aria-current={index === muralStep ? 'step' : undefined}
                title={label}
                onClick={() => goToMuralStep(index)}
              />
            </li>
          )
        })}
        <li className="mural-rail-board">
          <button
            type="button"
            aria-label={t('mural.board')}
            aria-current={onBoard ? 'step' : undefined}
            title={t('mural.board')}
            onClick={() => goToMuralStep(BOARD_STEP)}
          />
        </li>
      </ol>
      {onBoard && !cameraMoving && (
        <p className="mural-hint">
          <span className="mural-hint-wheel" aria-hidden="true" />
          <span>
            {t('mural.hint')}
            <small>{t('mural.hintKeys')}</small>
          </span>
        </p>
      )}
    </>
  )
}

/** Caption for the focused object, with a way back to the overview (also Esc). */
export default function FocusPanel() {
  const { focus, changeFocus, muralStep } = useScene()
  const t = useT()
  if (focus === 'overview') return null
  const paper = focus === 'mural' && muralStep >= 0 ? MURAL.papers[muralStep] : null
  return (
    <aside className={`focus-panel${focus === 'mural' ? ' focus-panel-mural' : ''}`} aria-live="polite">
      <div>
        <span className="focus-kicker">
          {paper
            ? `${t('focus.kicker')} · ${t('mural.counter', { current: pad(muralStep + 1), total: pad(MURAL.papers.length) })}`
            : t('focus.kicker')}
        </span>
        <h2>{paper ? t(`mural.papers.${paper.id}.label`) : t(`focus.${focus}.title`)}</h2>
        {!paper && <p>{t(`focus.${focus}.text`)}</p>}
      </div>
      {focus === 'mural' && <MuralGuide />}
      <button type="button" className="focus-back" onClick={() => changeFocus('overview')}>
        {t('focus.back')} <kbd>Esc</kbd>
      </button>
    </aside>
  )
}
