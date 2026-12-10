import { useEffect, useMemo } from 'react'
import { useScene } from '../SceneContext.js'

const setCursor = (cursor) => {
  document.body.style.cursor = cursor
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
  useEffect(() => () => setCursor(''), [])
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
        setCursor('pointer')
        hover(focus)
      }}
      onPointerOut={() => {
        if (terminalPointer.current) return
        setCursor('')
        hover(null)
      }}
    />
  )
}
