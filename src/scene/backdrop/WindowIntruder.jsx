import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, LinearFilter } from 'three'
import { creepZoom, figurePose, shakeAt } from '../../config/intruder.js'
import { useScene } from '../SceneContext.js'
import { drawFigure, FIGURE_CANVAS_SIZE, setFigureTexture } from './windowFigure.js'

function createFigureTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = FIGURE_CANVAS_SIZE
  canvas.height = FIGURE_CANVAS_SIZE
  const texture = new CanvasTexture(canvas)
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  return texture
}

/**
 * Moves the visitor's silhouette behind the blinds and lets the camera creep in and shake with
 * his steps. The camera work is a view offset, so it never fights CameraDirector's tweens.
 * Mounted only while he is outside. Renders nothing.
 */
export default function WindowIntruder() {
  const { intruderClock } = useScene()
  const camera = useThree((state) => state.camera)
  const figure = useRef(null)

  useEffect(() => {
    const texture = createFigureTexture()
    figure.current = texture
    setFigureTexture(texture)
    return () => {
      figure.current = null
      setFigureTexture(null)
      texture.dispose()
      camera.clearViewOffset()
    }
  }, [camera])

  useFrame(({ camera: view, size: { width, height } }) => {
    if (!figure.current) return
    const time = (performance.now() - intruderClock.current) / 1000
    drawFigure(figure.current.image.getContext('2d'), figurePose(time))
    figure.current.needsUpdate = true
    const zoom = creepZoom(time)
    const [viewWidth, viewHeight] = [width / zoom, height / zoom]
    view.setViewOffset(width, height, (width - viewWidth) / 2, (height - viewHeight) / 2 + shakeAt(time) * height, viewWidth, viewHeight)
  })
  return null
}
