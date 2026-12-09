import { useEffect } from 'react'
import { useScene } from '../SceneContext.js'

const setCursor = (cursor) => {
  document.body.style.cursor = cursor
}

/**
 * Invisible box that focuses the camera on `focus` when clicked from the overview and
 * highlights the object on hover. While the pointer is over the CRT screen (which handles
 * its own pointer events) the other hotspots ignore hover.
 */
export default function Hotspot({ focus, position, size }) {
  const { changeFocus, hover, interactionsEnabled, terminalPointer } = useScene()
  useEffect(() => () => setCursor(''), [])

  return (
    <mesh
      position={position}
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
    >
      <boxGeometry args={size} />
      <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} />
    </mesh>
  )
}
