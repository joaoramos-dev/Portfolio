import { useLayoutEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { gsap } from 'gsap'
import {
  CAMERA_FOV,
  CAMERA_OPENING,
  CAMERA_TWEEN,
  CAMERA_VIEWS,
  COMPACT_OVERVIEW,
  MURAL_STEP_TWEEN,
  MURAL_WALL_SHIFT,
  WINDOW_VIEW_FIT,
} from '../config/scene.js'
import MURAL from '../data/mural.json'
import { COMPACT_PAPER, boardView, paperView } from '../lib/muralViews.js'
import { useScene } from './SceneContext.js'

/** Camera view for the current focus; inside the mural, the current paper (or the whole board). */
function viewFor(focus, { muralPaper, muralPart }, size) {
  if (focus === 'overview' && size.width < COMPACT_OVERVIEW.maxWidth) return COMPACT_OVERVIEW.view
  if (focus === 'mural' && muralPaper >= 0) {
    return paperView({
      board: MURAL.board,
      paper: MURAL.papers[muralPaper],
      wallShift: MURAL_WALL_SHIFT,
      fovDegrees: CAMERA_FOV,
      aspect: size.width / size.height,
      compact: size.width < COMPACT_PAPER.maxWidth,
      part: muralPart,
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
  if (focus === 'window') {
    const { position, target } = CAMERA_VIEWS.window
    const pullBack = Math.min(WINDOW_VIEW_FIT.maxPullBack, Math.max(1, (WINDOW_VIEW_FIT.aspect * size.height) / size.width))
    return { position: position.map((value, axis) => target[axis] + (value - target[axis]) * pullBack), target }
  }
  return CAMERA_VIEWS[focus] || CAMERA_VIEWS.overview
}

/**
 * Moves the camera to the focused view: a gsap tween, or a cut with reduced motion. Moving
 * between mural papers uses the shorter MURAL_STEP_TWEEN. Once, when the scene is revealed, it
 * plays the opening push-in (CAMERA_OPENING); opening a view or resizing takes over from it.
 */
export default function CameraDirector() {
  const { focus, muralPaper, muralPart, reducedMotion, sceneReady } = useScene()
  const { camera, invalidate, size } = useThree()
  const target = useRef(new Vector3(...CAMERA_VIEWS.overview.target))
  const lastFocus = useRef(focus)
  const opened = useRef(false)

  useLayoutEffect(() => {
    const compactOverview = focus === 'overview' && size.width < COMPACT_OVERVIEW.maxWidth
    const view = viewFor(focus, { muralPaper, muralPart }, size)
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
  }, [camera, focus, muralPaper, muralPart, invalidate, reducedMotion, size])

  useLayoutEffect(() => {
    if (!sceneReady || opened.current) return undefined
    opened.current = true
    if (reducedMotion || focus !== 'overview') return undefined
    const view = viewFor(focus, -1, size)
    const end = new Vector3(...view.position)
    const aim = new Vector3(...view.target)
    camera.position
      .copy(end)
      .sub(aim)
      .multiplyScalar(1 + CAMERA_OPENING.pullBack)
      .add(aim)
    camera.position.y += CAMERA_OPENING.lift
    camera.lookAt(aim)
    target.current.copy(aim)
    const { duration, ease } = CAMERA_OPENING
    const tween = gsap.to(camera.position, { x: end.x, y: end.y, z: end.z, duration, ease, onUpdate: () => camera.lookAt(aim) })
    return () => tween.kill()
  }, [camera, focus, reducedMotion, sceneReady, size])

  return null
}
