import { useLayoutEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { gsap } from 'gsap'
import { CAMERA_FOV, CAMERA_TWEEN, CAMERA_VIEWS, COMPACT_OVERVIEW } from '../config/scene.js'
import { useScene } from './SceneContext.js'

/** Moves the camera to the focused view: a gsap tween, or a cut with reduced motion. */
export default function CameraDirector() {
  const { focus, reducedMotion } = useScene()
  const { camera, invalidate, size } = useThree()
  const target = useRef(new Vector3(...CAMERA_VIEWS.overview.target))

  useLayoutEffect(() => {
    const compactOverview = focus === 'overview' && size.width < COMPACT_OVERVIEW.maxWidth
    const view = compactOverview ? COMPACT_OVERVIEW.view : CAMERA_VIEWS[focus] || CAMERA_VIEWS.overview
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
    const lookAtTarget = () => {
      camera.lookAt(target.current)
      invalidate()
    }
    const [x, y, z] = view.position
    const [targetX, targetY, targetZ] = view.target
    const positionTween = gsap.to(camera.position, { x, y, z, ...CAMERA_TWEEN, onUpdate: invalidate })
    const targetTween = gsap.to(target.current, {
      x: targetX,
      y: targetY,
      z: targetZ,
      ...CAMERA_TWEEN,
      onUpdate: lookAtTarget,
      onComplete: lookAtTarget,
    })
    return () => {
      positionTween.kill()
      targetTween.kill()
    }
  }, [camera, focus, invalidate, reducedMotion, size.width])

  return null
}
