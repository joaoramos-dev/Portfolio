import { useEffect, useRef } from 'react'
import { isRoomLit } from '../config/boot.js'
import { isIntruderOutside } from '../config/intruder.js'
import { FOCUS_TARGETS } from '../config/scene.js'
import { useT } from '../i18n/index.js'
import { useScene } from '../scene/SceneContext.js'

/** Line icons on a 24px grid, drawn with the same 1.5px stroke as the mural scroll cue. */
const ICONS = {
  computer: (
    <>
      <rect x="3" y="4" width="18" height="12.5" rx="1.5" />
      <path d="M6.5 7.5h6M6.5 10h4M12 16.5V20M8.5 20h7" />
    </>
  ),
  mural: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="M6.5 7.5h5v4h-5zM12.5 11h5v5.5h-5z" />
      <path d="M8.5 7.5l7 3.5" />
    </>
  ),
  photo: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <rect x="8" y="6" width="8" height="10" />
      <circle cx="12" cy="9.8" r="1.7" />
      <path d="M9 16c.6-1.8 5.4-1.8 6 0" />
    </>
  ),
}

/**
 * Game-style HUD at the bottom centre: one icon per hotspot, spaced apart. The icon of the open
 * view is lit with its name under it, and the way back to the desk (also Esc, or the lit icon
 * pressed again) sits below. When a view opened from here is left, focus returns to the button
 * that opened it. It stays hidden and disabled until the lamp is on,
 * and while the easter egg has the stage (Esc still leaves).
 */
export default function SceneNav() {
  const { focus, changeFocus, bootStep, intruderPhase } = useScene()
  const available = isRoomLit(bootStep) && !isIntruderOutside(intruderPhase)
  const t = useT()
  const buttons = useRef({})
  const openedFrom = useRef(null)

  useEffect(() => {
    if (focus !== 'overview' || !openedFrom.current) return
    const button = buttons.current[openedFrom.current]
    openedFrom.current = null
    // Only take focus back from the scene itself (the terminal input) or from nowhere.
    const active = document.activeElement
    if (!active || active === document.body || active.closest('.scene-renderer')) button?.focus({ preventScroll: true })
  }, [focus])

  return (
    <nav className={`scene-nav${available ? '' : ' scene-nav-waiting'}`} aria-label={t('nav.label')}>
      <div className="scene-nav-icons">
        {FOCUS_TARGETS.map((target) => {
          const open = focus === target
          return (
            <button
              key={target}
              ref={(element) => {
                buttons.current[target] = element
              }}
              type="button"
              disabled={!available}
              aria-label={t(`nav.${target}`)}
              aria-pressed={open}
              onClick={() => {
                if (open) return changeFocus('overview')
                openedFrom.current = target
                changeFocus(target)
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {ICONS[target]}
              </svg>
              <span className="scene-nav-label" aria-hidden="true">
                {t(`nav.short.${target}`)}
              </span>
            </button>
          )
        })}
      </div>
      {FOCUS_TARGETS.includes(focus) && (
        <button type="button" className="scene-nav-back" onClick={() => changeFocus('overview')}>
          {t('focus.back')} <kbd>Esc</kbd>
        </button>
      )}
    </nav>
  )
}
