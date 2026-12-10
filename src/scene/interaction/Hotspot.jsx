import { useEffect, useMemo } from 'react'
import { useScene } from '../SceneContext.js'

/** Switches the site cursor to its pointer form while a hotspot is under the pointer (base.css). */
const setPointing = (pointing) => {
  document.body.classList.toggle('is-pointing', pointing)
}

/**
 * Empty pointer target (a group, so nothing is rendered) that focuses the camera on `focus`
 * when clicked from the overview and highlights the object on hover. Its raycast tests the
 * focus object's own meshes (`targets`), so only the object's silhouette selects it, not a
 * bounding box around it. While the pointer is over the CRT screen (which handles its own
 * pointer events) the other hotspots ignore hover.
 */
export default function Hotspot({ focus, targets }) {
  const { changeFocus, hover, interactionsEnabled, terminalPointer } = useScene()
  useEffect(() => () => setPointing(false), [])
  const raycast = useMemo(
    () =>
      function raycastTargets(raycaster, intersects) {
        const hit = raycaster.intersectObjects(targets, false)[0]
        if (hit) intersects.push({ ...hit, object: this })
      },
    [targets],
  )

  return (
    <group
      name={`Hotspot_${focus}`}
      raycast={raycast}
      onClick={(event) => {
        event.stopPropagation()
        if (interactionsEnabled) changeFocus(focus)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        if (!interactionsEnabled || (terminalPointer.current && focus !== 'computer')) return
        setPointing(true)
        hover(focus)
      }}
      onPointerOut={() => {
        if (terminalPointer.current) return
        setPointing(false)
        hover(null)
      }}
    />
  )
}
