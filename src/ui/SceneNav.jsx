import { useEffect, useRef } from 'react'
import { FOCUS_TARGETS } from '../config/scene.js'
import { useT } from '../i18n/index.js'
import { useScene } from '../scene/SceneContext.js'

const NAV_TARGETS = [...FOCUS_TARGETS, 'overview']

/**
 * Keyboard access to the hotspots: a skip-link style menu, visually hidden until one of its
 * buttons receives focus. When a view opened from here is left (e.g. with Esc from the
 * terminal, whose input then becomes disabled) focus returns to the button that opened it.
 */
export default function SceneNav() {
  const { focus, changeFocus, sceneReady } = useScene()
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
    <nav className="scene-nav" aria-label={t('nav.label')}>
      {NAV_TARGETS.map((target) => (
        <button
          key={target}
          ref={(element) => {
            buttons.current[target] = element
          }}
          type="button"
          disabled={!sceneReady}
          aria-current={focus === target ? 'true' : undefined}
          onClick={() => {
            if (target !== 'overview') openedFrom.current = target
            changeFocus(target)
          }}
        >
          {t(`nav.${target}`)}
        </button>
      ))}
    </nav>
  )
}
