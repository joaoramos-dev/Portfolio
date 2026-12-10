import { useLayoutEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { gsap } from 'gsap'
import { CAMERA_FOV, CAMERA_TWEEN, CAMERA_VIEWS, COMPACT_OVERVIEW, MURAL_STEP_TWEEN, MURAL_WALL_SHIFT } from '../config/scene.js'
import MURAL from '../data/mural.json'
import { COMPACT_PAPER, boardView, paperView } from '../lib/muralViews.js'
import { useScene } from './SceneContext.js'

/** Camera view for the current focus; inside the mural, the current paper (or the whole board). */
function viewFor(focus, muralStep, size) {
  if (focus === 'overview' && size.width < COMPACT_OVERVIEW.maxWidth) return COMPACT_OVERVIEW.view
  if (focus === 'mural' && muralStep >= 0) {
    return paperView({
      board: MURAL.board,
      paper: MURAL.papers[muralStep],
      wallShift: MURAL_WALL_SHIFT,
      fovDegrees: CAMERA_FOV,
      aspect: size.width / size.height,
      compact: size.width < COMPACT_PAPER.maxWidth,
    })
  }
  if (focus === 'mural') {
    return boardView({
      board: MURAL.board,
      wallShift: MURAL_WALL_SHIFT,
      fovDegrees: CAMERA_FOV,
      aspect: size.width / size.height,
      compact: size.width < COMPACT_PAPER.maxWidth,
    })
  }
  return CAMERA_VIEWS[focus] || CAMERA_VIEWS.overview
}

/**
 * Moves the camera to the focused view: a gsap tween, or a cut with reduced motion. Moving
 * between mural papers uses the shorter MURAL_STEP_TWEEN.
 */
export default function CameraDirector() {
  const { focus, muralStep, reducedMotion } = useScene()
  const { camera, invalidate, size } = useThree()
  const target = useRef(new Vector3(...CAMERA_VIEWS.overview.target))
  const lastFocus = useRef(focus)

  useLayoutEffect(() => {
    const compactOverview = focus === 'overview' && size.width < COMPACT_OVERVIEW.maxWidth
    const view = viewFor(focus, muralStep, size)
    const stepChange = lastFocus.current === focus && focus === 'mural'
    lastFocus.current = focus
    camera.fov = compactOverview ? COMPACT_OVERVIEW.fov : CAMERA_FOV
    camera.updateProjectionMatrix()
    if (reducedMotion) {
      camera.position.set(...view.position)
      target.current.set(...view.target)
      camera.lookAt(...view.target)
      invalidate()
      return undefined
    }
    if (focus === 'overview' && camera.position.distanceTo(new Vector3(...view.position)) < 0.001) {
      camera.lookAt(...view.target)
      invalidate()
      return undefined
    }
    gsap.killTweensOf(camera.position)
    gsap.killTweensOf(target.current)
    const tween = stepChange ? MURAL_STEP_TWEEN : CAMERA_TWEEN
    const lookAtTarget = () => {
      camera.lookAt(target.current)
      invalidate()
    }
    const [x, y, z] = view.position
    const [targetX, targetY, targetZ] = view.target
    const positionTween = gsap.to(camera.position, { x, y, z, ...tween, onUpdate: invalidate })
    const targetTween = gsap.to(target.current, {
      x: targetX,
      y: targetY,
      z: targetZ,
      ...tween,
      onUpdate: lookAtTarget,
      onComplete: lookAtTarget,
    })
    return () => {
      positionTween.kill()
      targetTween.kill()
    }
  }, [camera, focus, muralStep, invalidate, reducedMotion, size])

  return null
}
