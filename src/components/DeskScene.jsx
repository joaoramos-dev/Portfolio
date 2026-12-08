import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Html, Lightformer, PerformanceMonitor, useGLTF } from '@react-three/drei'
import { ACESFilmicToneMapping, BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Object3D, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { gsap } from 'gsap'
import { playStartupSound } from '../lib/startupAudio.js'

// Web copies built by `npm run optimize:models` (WebP textures + meshopt geometry).
// Keep these URLs in sync with the <link rel="preload"> tags in index.html.
const DESK_MODEL_URL = `${import.meta.env.BASE_URL}models/web/desk_room_web.glb?rev=web-opt-20261208-1`
const CRT_MODEL_URL = `${import.meta.env.BASE_URL}models/web/crt_alinhado.glb?rev=web-opt-20261208-1`
const MURAL_CASE_PROPS_URL = `${import.meta.env.BASE_URL}models/web/mural_case_props.glb?rev=web-opt-20261208-1`
const REVISED_LAMP_MODEL_URL = `${import.meta.env.BASE_URL}models/web/desk_lamp_realistic.glb?rev=web-opt-20261208-1`
// Start every download in parallel as soon as this module is evaluated, instead of
// waiting for React to mount (and instead of the lamp waiting for the other three).
for (const url of [DESK_MODEL_URL, CRT_MODEL_URL, MURAL_CASE_PROPS_URL, REVISED_LAMP_MODEL_URL]) useGLTF.preload(url)
const CRT_YAW = -0.2688
const CRT_PIVOT = [0.08, 0.476]
const LAMP_TABLE_INSET = 0.09
// Same 1–1.25 pixel-ratio range as before; weak GPUs may drop to 0.75 at runtime.
const MAX_DPR = typeof window === 'undefined' ? 1 : Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.25)
const MIN_DPR = 0.75
const CRT_SCREEN_PIXEL_WIDTH = 302
const CRT_SCREEN_PIXEL_HEIGHT = 245
const CRT_SCREEN_UV = { minU: 0.331, maxU: 0.488, minV: 0.329, maxV: 0.436 }
const TERMINAL_VISIBLE_ROWS = 10
const TERMINAL_SCROLLBAR = { x: 293, y: 31, width: 3, height: 180 }
const rotateCrtPoint = ([x, y, z]) => {
  const offsetX = x - CRT_PIVOT[0]
  const offsetZ = z - CRT_PIVOT[1]
  const cosine = Math.cos(CRT_YAW)
  const sine = Math.sin(CRT_YAW)
  return [
    CRT_PIVOT[0] + offsetX * cosine + offsetZ * sine,
    y,
    CRT_PIVOT[1] - offsetX * sine + offsetZ * cosine,
  ]
}

const CAMERA_VIEWS = {
  overview: { position: [3.15, 1.75, 1.15], target: [0.18, 0.88, 1.16] },
  computer: { position: [1.65, 1.2, 0.93], target: rotateCrtPoint([0.32, 1.244, 0.4945]) },
  mural: { position: [1.15, 1.35, 1.47], target: [-0.12, 1.31, 1.46] },
  photo: { position: [0.50, 0.87, 1.19], target: [-0.034, 0.82, 1.116] },
}

const FOCUS_DETAILS = {
  mural: { title: 'Sobre mim & competências', text: 'Engenheiro de Software na Alterdata desde 05/2025. Atuo com aplicações seguras, migração de dados em escala e IA aplicada.' },
  photo: { title: 'Vamos conversar', text: 'Estou aberto a novos desafios e colabora\u00e7\u00f5es. Use o terminal do computador para navegar pelos projetos e formas de contato.' },
}

const ENGLISH_COPY = {
  mural: { title: 'About me & skills', text: 'Software Engineer at Alterdata since 05/2025. I work on secure applications, large-scale data migration, and applied AI.' },
  photo: { title: "Let's talk", text: 'I am open to new challenges and collaborations. Use the computer terminal to explore projects and ways to get in touch.' },
  computer: { title: 'Project terminal', text: 'Explore the Linux terminal on the computer screen. Type "help" to see the available commands.' },
  greeting: 'Type help to list the commands.',
  help: ['whoami', 'whatido', 'roles', 'stats --user joaoramos-dev', 'contact', 'projects', 'help'],
  work: ['I turn disorganized business data into software', 'that runs in production, and apply AI where it truly', 'saves effort.', 'Ideas shape worlds; technology improves quality of life.'],
  roles: ['Software Engineer', 'Data Engineer', 'Artificial Intelligence Engineer'],
  projectLoading: 'Fetching public repositories\u2026', projectEmpty: 'No public project repositories were found.',
  githubError: 'Could not reach GitHub. Please try again shortly.', statsUsage: 'Usage: stats --user joaoramos-dev',
  statsLoading: 'Loading the latest GitHub Actions statistics\u2026', unavailable: 'not available',
  age: 'Age', repositories: 'Repositories', commits: 'Commits', stars: 'Stars', lines: 'Lines added',
  statsUpdated: 'Updated daily by GitHub Actions.', statsError: 'Could not load statistics. Please try again shortly.',
  commandError: (command) => `${command}: command not found. Type help to see the available options.`,
  phone: 'Phone', terminalOutput: 'Terminal output', investigation: 'POINT OF INTEREST', back: '\u2190 Back to desk',
}

const CRT_BOOT_LINES = [
  'PhoenixBIOS 4.0 Release 6.0',
  'Copyright 1985-2003 Phoenix',
  'CPU: Intel Pentium III 800MHz',
  'Memory Test: 65536K OK',
  'Detecting IDE drives...',
  'Primary Master: QUANTUM FIREBALL',
  'GRUB loading stage 1.5',
  "Booting 'Slackware Linux'",
  'Loading Linux 2.6.18.8...',
  'Uncompressing Linux... OK',
  'Memory: 255MB available',
  'Mounting root filesystem...',
  'INIT: version 2.86 booting',
  'Starting udev: [ OK ]',
  'Mounting local filesystems: [ OK ]',
  'Starting network services: [ OK ]',
  'Starting login manager: [ OK ]',
  'Welcome to Slackware Linux',
]

const LAMP_CYCLE_SECONDS = 40
const LAMP_FLICKER_KEYS = [
  [0, 0.1], [0.12, 1], [0.18, 0.18], [0.23, 0.9], [0.27, 0.05],
  [0.4, 1], [0.47, 0.56], [0.54, 0.95], [0.7, 0.93],
  [10.25, 0.9], [10.32, 0.08], [10.44, 1], [10.51, 0.5], [10.61, 0.95],
  [20.3, 0.95], [20.38, 0.05], [20.5, 1], [20.58, 0.28], [20.7, 0.94],
  [30.4, 0.95], [30.47, 0.06], [30.59, 0.9], [30.67, 0.35], [30.8, 0.95],
  [39.5, 0.95], [39.56, 0.04], [39.68, 0.9], [39.77, 0.25], [39.86, 0.95],
  [39.94, 0.1], [LAMP_CYCLE_SECONDS, 0.1],
]

function getLampFlicker(time) {
  const cycleTime = time % LAMP_CYCLE_SECONDS
  for (let index = 1; index < LAMP_FLICKER_KEYS.length; index += 1) {
    const [endTime, endIntensity] = LAMP_FLICKER_KEYS[index]
    if (cycleTime > endTime) continue
    const [startTime, startIntensity] = LAMP_FLICKER_KEYS[index - 1]
    const progress = (cycleTime - startTime) / (endTime - startTime)
    return startIntensity + (endIntensity - startIntensity) * progress
  }
  return LAMP_FLICKER_KEYS[0][1]
}

const BOOT_LAMP_KEYS = [
  [0, 0], [0.12, 0], [0.3, 0.85], [0.42, 0.05], [0.56, 0.65],
  [0.7, 0.1], [0.86, 0.95], [1, 0], [1.13, 0.78], [1.27, 0.06],
  [1.42, 1], [1.55, 0.82], [1.68, 1],
]

function getBootLampFlicker(time) {
  for (let index = 1; index < BOOT_LAMP_KEYS.length; index += 1) {
    const [endTime, endIntensity] = BOOT_LAMP_KEYS[index]
    if (time > endTime) continue
    const [startTime, startIntensity] = BOOT_LAMP_KEYS[index - 1]
    const progress = (time - startTime) / (endTime - startTime)
    return startIntensity + (endIntensity - startIntensity) * progress
  }
  return 1
}

const CIGARETTE_SMOKE_VERTEX_SHADER = `
  varying vec3 vWorldPosition;
  void main() {
    vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vWorldPosition = worldPosition;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
  }
`

const CIGARETTE_SMOKE_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFill;
  uniform int uSteps;
  uniform vec3 uCameraPosition;
  uniform vec3 uBoundsMin;
  uniform vec3 uBoundsMax;
  uniform vec3 uColor;
  varying vec3 vWorldPosition;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash31(i);
    float b = hash31(i + vec3(1.0, 0.0, 0.0));
    float c = hash31(i + vec3(0.0, 1.0, 0.0));
    float d = hash31(i + vec3(1.0, 1.0, 0.0));
    float e = hash31(i + vec3(0.0, 0.0, 1.0));
    float f1 = hash31(i + vec3(1.0, 0.0, 1.0));
    float g = hash31(i + vec3(0.0, 1.0, 1.0));
    float h = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(a, b, f.x), mix(c, d, f.x), f.y),
      mix(mix(e, f1, f.x), mix(g, h, f.x), f.y),
      f.z
    );
  }

  void main() {
    vec3 rayDirection = normalize(vWorldPosition - uCameraPosition);
    vec3 inverseDirection = 1.0 / rayDirection;
    vec3 firstIntersection = (uBoundsMin - uCameraPosition) * inverseDirection;
    vec3 secondIntersection = (uBoundsMax - uCameraPosition) * inverseDirection;
    vec3 nearPlane = min(firstIntersection, secondIntersection);
    vec3 farPlane = max(firstIntersection, secondIntersection);
    float rayStart = max(max(nearPlane.x, nearPlane.y), nearPlane.z);
    float rayEnd = min(min(farPlane.x, farPlane.y), farPlane.z);
    if (rayEnd <= rayStart) discard;

    const int MAX_STEPS = 16;
    float stepLength = (rayEnd - rayStart) / float(uSteps);
    float accumulatedAlpha = 0.0;
    vec3 accumulatedColor = vec3(0.0);

    for (int step = 0; step < MAX_STEPS; step++) {
      if (step >= uSteps) break;
      float distanceAlongRay = rayStart + (float(step) + 0.5) * stepLength;
      vec3 worldPosition = uCameraPosition + rayDirection * distanceAlongRay;
      vec3 localPosition = (worldPosition - uBoundsMin) / (uBoundsMax - uBoundsMin);
      float height = localPosition.y;
      float frontNoise = noise3(vec3(localPosition.x * 4.2 + uTime * 0.14, localPosition.z * 4.2 - uTime * 0.11, 2.7));
      float fillHeight = uFill + (frontNoise - 0.5) * 0.28 * min(uFill * 1.8, 1.0);
      if (height > fillHeight + 0.06) continue;

      vec2 plumeCenter = vec2(0.5);
      plumeCenter.x += (noise3(vec3(height * 3.8 + 2.3, 3.1, uTime * 0.09)) - 0.5) * height * 0.9;
      plumeCenter.y += (noise3(vec3(7.4, height * 3.2 + 1.2, uTime * 0.08)) - 0.5) * height * 0.9;
      plumeCenter.x += (noise3(vec3(height * 10.0, uTime * 0.16 + 4.0, 3.7)) - 0.5) * height * 0.28;
      plumeCenter.y += (noise3(vec3(5.3, height * 9.0, uTime * 0.14 + 8.1)) - 0.5) * height * 0.28;
      float plumeRadius = 0.055 + pow(height, 0.82) * 0.33;
      vec3 boundaryCoord = vec3(localPosition.x * 12.0 + uTime * 0.035, height * 8.0 - uTime * 0.1, localPosition.z * 12.0 - uTime * 0.03);
      float boundaryVariation = noise3(boundaryCoord) - 0.5;
      float radialDistance = length((localPosition.xz - plumeCenter) * vec2(1.0, 1.08));
      float softBoundary = 1.0 - smoothstep(plumeRadius * (0.52 + boundaryVariation * 0.42), plumeRadius * (1.14 + boundaryVariation * 0.5), radialDistance);

      vec3 flow = vec3(
        (localPosition.x - plumeCenter.x) * 9.0,
        height * 6.0,
        (localPosition.z - plumeCenter.y) * 9.0
      );
      flow -= vec3(uTime * 0.12, uTime * 0.24, -uTime * 0.09);
      vec3 warp = vec3(
        noise3(flow * 0.72 + vec3(uTime * 0.055, 2.1, 4.7)),
        noise3(flow * 0.72 + vec3(8.3, uTime * 0.045, 1.6)),
        noise3(flow * 0.72 + vec3(3.2, 6.4, uTime * 0.05))
      ) - 0.5;
      vec3 warpedFlow = flow + warp * (0.9 + height * 1.1);
      float broadDensity = noise3(warpedFlow * 1.15);
      float midDensity = noise3(warpedFlow * 2.7 + vec3(5.2, 2.8, 7.1));
      float fineDensity = noise3(warpedFlow * 5.8 + vec3(8.1, 1.3, 3.4));
      float wispyDensity = 0.07 + 0.93 * smoothstep(0.31 + height * 0.05, 0.68, broadDensity * 0.55 + midDensity * 0.3 + fineDensity * 0.15);

      float emission = smoothstep(0.0, 0.035, height) * exp(-height * 1.7) * (1.0 - smoothstep(0.76, 1.0, height));
      float fillEdge = 1.0 - smoothstep(fillHeight - 0.075, fillHeight + 0.06, height);
      float billow = 0.86 + 0.14 * (0.5 + 0.5 * sin(uTime * 1.4 - height * 7.0 + broadDensity * 5.0));
      float density = wispyDensity * softBoundary * emission * fillEdge * billow * (1.1 + midDensity * 0.65);
      float sampleAlpha = 1.0 - exp(-density * uOpacity * stepLength * 7.5);
      float transmission = 1.0 - accumulatedAlpha;
      float softLighting = 0.78 + broadDensity * 0.18 + (1.0 - height) * 0.08;
      accumulatedColor += uColor * softLighting * sampleAlpha * transmission;
      accumulatedAlpha += transmission * sampleAlpha;
      if (accumulatedAlpha > 0.98) break;
    }

    gl_FragColor = vec4(accumulatedColor / max(accumulatedAlpha, 0.0001), accumulatedAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function SmokePlume({ position, rise = 0.42, width = 0.16, opacity = 0.9, color = '#c2beb8', animate = true, active, fillDuration = 2.8, startDelay = 0, lowQuality = false }) {
  const { camera, size } = useThree()
  const plume = useRef(null)
  const boundsMin = useMemo(() => new Vector3(), [])
  const boundsMax = useMemo(() => new Vector3(), [])
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), [])
  const material = useMemo(() => new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uFill: { value: 0 },
      uSteps: { value: 16 },
      uCameraPosition: { value: new Vector3() },
      uBoundsMin: { value: new Vector3() },
      uBoundsMax: { value: new Vector3() },
      uColor: { value: new Color(color) },
    },
    vertexShader: CIGARETTE_SMOKE_VERTEX_SHADER,
    fragmentShader: CIGARETTE_SMOKE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  }), [])
  const activeAt = useRef(null)

  useEffect(() => {
    activeAt.current = active ? performance.now() + startDelay * 1000 : null
  }, [active])

  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])

  useFrame(() => {
    if (!plume.current) return
    const elapsed = activeAt.current === null ? 0 : Math.max(0, (performance.now() - activeAt.current) / 1000)
    boundsMin.set(position[0] - width / 2, position[1], position[2] - width / 2)
    boundsMax.set(position[0] + width / 2, position[1] + rise, position[2] + width / 2)
    camera.getWorldPosition(material.uniforms.uCameraPosition.value)
    material.uniforms.uBoundsMin.value.copy(boundsMin)
    material.uniforms.uBoundsMax.value.copy(boundsMax)
    material.uniforms.uSteps.value = size.width < 720 || lowQuality ? 8 : 16
    material.uniforms.uTime.value = animate ? elapsed : 0
    const fillProgress = Math.min(1, elapsed / fillDuration)
    material.uniforms.uFill.value = active ? fillProgress * fillProgress * (3 - 2 * fillProgress) : 0
    material.uniforms.uOpacity.value = active ? opacity * Math.min(1, elapsed / 1.4) : 0
    // The raymarch is the most expensive shader in the scene: skip it while fully transparent.
    plume.current.visible = material.uniforms.uOpacity.value > 0
  })

  return <mesh
    ref={plume}
    geometry={geometry}
    material={material}
    position={[position[0], position[1] + rise / 2, position[2]]}
    scale={[width, rise, width]}
    frustumCulled={false}
  />
}

function CameraDirector({ focus, reducedMotion }) {
  const { camera, invalidate, size } = useThree()
  const target = useRef(new Vector3(...CAMERA_VIEWS.overview.target))
  useLayoutEffect(() => {
    const compactOverview = focus === 'overview' && size.width < 600
    const view = compactOverview
      ? { position: [5.2, 2.4, 1.15], target: CAMERA_VIEWS.overview.target }
      : CAMERA_VIEWS[focus] || CAMERA_VIEWS.overview
    camera.fov = compactOverview ? 72 : 34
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
    const positionTween = gsap.to(camera.position, { x: view.position[0], y: view.position[1], z: view.position[2], duration: 1.9, ease: 'power3.inOut', onUpdate: invalidate })
    const targetTween = gsap.to(target.current, { x: view.target[0], y: view.target[1], z: view.target[2], duration: 1.9, ease: 'power3.inOut', onUpdate: () => { camera.lookAt(target.current); invalidate() }, onComplete: () => { camera.lookAt(target.current); invalidate() } })
    return () => { positionTween.kill(); targetTween.kill() }
  }, [camera, focus, invalidate, reducedMotion, size.width])
  return null
}

function Hotspot({ position, size, focus, onFocus, onHover, enabled, terminalPointer }) {
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  return <mesh position={position} onClick={(event) => { event.stopPropagation(); if (!enabled) return; onFocus(focus) }} onPointerOver={(event) => { event.stopPropagation(); if (!enabled || (terminalPointer.current && focus !== 'computer')) return; document.body.style.cursor = 'pointer'; onHover(focus) }} onPointerOut={() => { if (!terminalPointer.current) { document.body.style.cursor = ''; onHover(null) } }}>
    <boxGeometry args={size} />
    <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} />
  </mesh>
}

function DeskLampLight({ bulbAnchor, animate = true, bootStep, bootStartedAt }) {
  const target = useMemo(() => new Object3D(), [])
  const light = useRef(null)
  const bulbWorldPosition = useMemo(() => new Vector3(0.18235, 1.63836, 1.41426), [])
  // Aim between the board and the desk props so the wide cone covers both.
  target.position.set(0.15, 0.95, 1.32)
  useFrame(({ clock }) => {
    if (!light.current) return
    if (bulbAnchor) {
      bulbAnchor.updateWorldMatrix(true, false)
      bulbAnchor.getWorldPosition(bulbWorldPosition)
      light.current.position.copy(bulbWorldPosition)
    }
    if (bootStep === 'off' || bootStep === 'breaker') { light.current.intensity = 0; return }
    if (bootStep === 'lamp-flicker') {
      const elapsed = (performance.now() - bootStartedAt.current) / 1000
      light.current.intensity = 24 * getBootLampFlicker(elapsed)
      return
    }
    if (!animate) { light.current.intensity = 24; return }
    const flicker = getLampFlicker(clock.elapsedTime)
    if (light.current) light.current.intensity = 24 * flicker
  })
  return <>
    <primitive object={target} />
    {/* The light originates at the incandescent bulb inside the socket. */}
    <spotLight ref={light} position={bulbWorldPosition} target={target} intensity={22 * LAMP_FLICKER_KEYS[0][1]} angle={0.88} penumbra={0.9} distance={3.2} decay={2} color="#ffb85f" castShadow={false} />
  </>
}

function createCaseCardTexture(kind) {
  const isHeader = kind === 'header'
  const canvas = document.createElement('canvas')
  canvas.width = isHeader ? 1200 : 600
  canvas.height = isHeader ? 240 : 1152
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = isHeader ? '#8c8062' : kind === 'evidence-02' ? '#8b826e' : '#8a7652'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  let seed = kind.length * 5231
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000 }
  for (let i = 0; i < (isHeader ? 1000 : 1500); i += 1) {
    ctx.fillStyle = random() > 0.5 ? 'rgba(45,34,23,.06)' : 'rgba(255,245,215,.06)'
    ctx.fillRect(random() * canvas.width, random() * canvas.height, 1 + random() * 2, 1)
  }
  ctx.fillStyle = '#241c14'
  ctx.strokeStyle = 'rgba(45,34,23,.66)'
  if (isHeader) {
    ctx.font = 'bold 28px monospace'; ctx.fillText('JOÃO RAMOS  /  ENGENHEIRO DE SOFTWARE', 38, 54)
    ctx.beginPath(); ctx.moveTo(38, 68); ctx.lineTo(1160, 68); ctx.stroke()
    ctx.font = 'bold 44px monospace'; ctx.fillText('DO LEGADO À ESCALA', 38, 110)
    ctx.save(); ctx.translate(1010, 108); ctx.rotate(-0.04)
    ctx.strokeStyle = '#7f352a'; ctx.lineWidth = 5; ctx.strokeRect(-160, -27, 320, 54)
    ctx.fillStyle = '#7f352a'; ctx.textAlign = 'center'; ctx.font = 'bold 17px monospace'; ctx.fillText('ALTERDATA · DESDE 05/2025', 0, 6); ctx.restore()
  } else {
    const writeLines = (lines, x, startY, lineHeight, font = '20px monospace', color = '#30261d') => {
      ctx.fillStyle = color
      ctx.font = font
      lines.forEach((line, index) => ctx.fillText(line, x, startY + index * lineHeight))
    }
    const drawNode = (x, y, width, title, detail, accent = false) => {
      ctx.fillStyle = accent ? '#9b4335' : '#645341'
      ctx.fillRect(x, y, width, 132)
      ctx.fillStyle = '#eadfca'; ctx.font = 'bold 18px monospace'; ctx.fillText(title, x + 12, y + 40)
      ctx.font = '16px monospace'; ctx.fillText(detail, x + 12, y + 78)
    }
    const drawArrow = (x1, y, x2) => {
      ctx.strokeStyle = '#9b4032'; ctx.lineWidth = 5
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x2 - 11, y - 9); ctx.lineTo(x2, y); ctx.lineTo(x2 - 11, y + 9); ctx.stroke()
    }
    const drawRule = (y) => {
      ctx.strokeStyle = 'rgba(70,52,36,.42)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(570, y); ctx.stroke()
    }
    const cardTitle = {
      'evidence-01': 'APLICAÇÕES SEGURAS',
      'evidence-02': 'MIGRAÇÃO & DADOS',
      'evidence-03': 'IA, CLOUD & MENTORIA',
    }[kind]
    ctx.font = 'bold 32px monospace'; ctx.fillText(cardTitle, 30, 88)
    ctx.beginPath(); ctx.moveTo(30, 119); ctx.lineTo(570, 119); ctx.stroke()
    if (kind === 'evidence-01') {
      writeLines(['Interfaces, APIs e acesso confiável'], 30, 170, 28, 'italic bold 22px Georgia, serif')
      drawNode(30, 238, 154, 'WEB', 'React · Next.js')
      drawNode(223, 238, 154, 'API', 'Node · Python', true)
      drawNode(416, 238, 154, 'ACESSO', 'JWT · Keycloak')
      drawArrow(187, 304, 216); drawArrow(380, 304, 409)
      writeLines(['TypeScript · REST · roles'], 42, 444, 28, 'bold 19px monospace', '#7d3b30')
      drawRule(486)
      writeLines(['TESTES AUTOMATIZADOS', 'pytest · integração · Playwright'], 42, 536, 42, 'bold 20px monospace')
      writeLines(['Cabeçalhos de segurança no frontend'], 42, 644, 30, '18px monospace')
      drawRule(710)
      writeLines(['ALTERDATA · ENGENHEIRO DE SOFTWARE', 'Desde 05/2025'], 42, 766, 38, 'bold 18px monospace', '#824136')
    } else if (kind === 'evidence-02') {
      writeLines(['Conversões confiáveis, do legado ao destino'], 30, 170, 28, 'italic bold 22px Georgia, serif')
      ctx.fillStyle = '#9b4335'; ctx.font = 'bold 44px monospace'; ctx.fillText('>1 MILHÃO', 34, 274)
      ctx.fillStyle = '#4b3a2b'; ctx.font = 'bold 27px monospace'; ctx.fillText('DE ARQUIVOS  →  ~5 MIN', 34, 324)
      writeLines(['eSocial · Delphi Tokyo → Python · de horas/dias'], 34, 366, 25, '16px monospace')
      drawRule(405)
      drawNode(30, 448, 116, 'COLETOR', 'Python')
      drawNode(174, 448, 116, 'PACOTES', 'internos', true)
      drawNode(318, 448, 116, 'FARM', 'agentes')
      drawNode(462, 448, 108, 'CARGA', 'validada', true)
      drawArrow(148, 514, 168); drawArrow(292, 514, 312); drawArrow(436, 514, 456)
      writeLines(['PostgreSQL · SQL Server', 'Firebird · SQLite · ETL', 'Arquitetura com tech lead'], 42, 640, 32, 'bold 18px monospace')
      drawRule(738)
      writeLines(['Especialista em Migração de Dados', '08/2023 – 07/2025'], 42, 788, 38, 'bold 18px monospace', '#824136')
    } else {
      writeLines(['IA e infraestrutura a serviço do negócio'], 30, 170, 28, 'italic bold 22px Georgia, serif')
      drawNode(30, 238, 154, 'FOLHA', 'rubricas')
      drawNode(223, 238, 154, 'MATCHING', 'IA + contexto', true)
      drawNode(416, 238, 154, 'DESTINO', 'PostgreSQL')
      drawArrow(187, 304, 216); drawArrow(380, 304, 409)
      writeLines(['Rubricas e eventos → PostgreSQL', 'Python · APIs de LLM · MCP eSocial'], 42, 444, 32, 'bold 18px monospace')
      drawRule(510)
      writeLines(['Docker · CI/CD · Google Cloud', 'Fly.io · Grafana · Datadog · Git'], 42, 540, 38, 'bold 18px monospace')
      drawRule(650)
      writeLines(['Projeto MCP eSocial · código aberto', 'Mentoria técnica · Alterdata Labs'], 42, 706, 38, 'bold 18px monospace', '#824136')
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 8
  return texture
}

const GITHUB_USERNAME = 'joaoramos-dev'
const PROFILE_STATS_URL = `https://raw.githubusercontent.com/${GITHUB_USERNAME}/${GITHUB_USERNAME}/main/assets/profile.svg`
let projectsCache = { fetchedAt: 0, data: null }
let statsCache = { fetchedAt: 0, data: null }

async function fetchPortfolioProjects() {
  if (projectsCache.data && Date.now() - projectsCache.fetchedAt < 60_000) return projectsCache.data
  const response = await fetch(`${import.meta.env.BASE_URL}data/projects.json`, { cache: 'no-store' })
  if (!response.ok) throw new Error(`Could not load projects (${response.status})`)
  const projects = await response.json()
  projectsCache = { fetchedAt: Date.now(), data: projects }
  return projects
}

async function fetchProfileStats() {
  if (statsCache.data && Date.now() - statsCache.fetchedAt < 5 * 60_000) return statsCache.data
  const response = await fetch(`${PROFILE_STATS_URL}?v=${Date.now()}`, { cache: 'no-store' })
  if (!response.ok) throw new Error(`GitHub respondeu com ${response.status}`)
  const svgText = await response.text()
  const document = new DOMParser().parseFromString(svgText, 'image/svg+xml')
  if (document.querySelector('parsererror')) throw new Error('Os dados do perfil est\u00e3o indispon\u00edveis')
  const nodes = [...document.querySelectorAll('text')].map((node) => node.textContent.trim())
  const readMetric = (label) => {
    const labelIndex = nodes.indexOf(label)
    const value = nodes.slice(labelIndex + 1).find((text) => text === '-' || /^\d[\d,]*$/.test(text))
    if (labelIndex < 0 || value === undefined) throw new Error(`M\u00e9trica ${label} n\u00e3o encontrada`)
    return value === '-' ? null : Number(value.replaceAll(',', ''))
  }
  const metrics = {
    age: readMetric('AGE'),
    repositories: readMetric('REPOSITORIES'),
    commits: readMetric('COMMITS'),
    stars: readMetric('STARS'),
    linesAdded: readMetric('LINES ADDED'),
  }
  statsCache = { fetchedAt: Date.now(), data: metrics }
  return metrics
}

function buildCrtScreenGeometry(crtModel) {
  const monitor = crtModel.getObjectByName('Monitor')
  if (!monitor?.isMesh) return null
  monitor.updateWorldMatrix(true, false)
  const source = monitor.geometry
  const positions = source.attributes.position
  const uvs = source.attributes.uv
  if (!positions || !uvs) return null

  const indices = source.index
  const vertexCount = indices ? indices.count : positions.count
  const outputPositions = []
  const outputUvs = []
  const point = new Vector3()
  const normal = new Vector3(1, 0, 0).transformDirection(monitor.matrixWorld)
  const { minU, maxU, minV, maxV } = CRT_SCREEN_UV
  for (let offset = 0; offset + 2 < vertexCount; offset += 3) {
    const ids = [0, 1, 2].map((corner) => indices ? indices.getX(offset + corner) : offset + corner)
    const centerU = ids.reduce((sum, id) => sum + uvs.getX(id), 0) / 3
    const centerV = ids.reduce((sum, id) => sum + uvs.getY(id), 0) / 3
    if (centerU < minU || centerU > maxU || centerV < minV || centerV > maxV) continue
    const tri = ids.map((id) => {
      point.fromBufferAttribute(positions, id).applyMatrix4(monitor.matrixWorld)
      point.addScaledVector(normal, 0.0015)
      return point.clone()
    })
    const faceNormal = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).normalize()
    if (faceNormal.dot(normal) < 0.8) continue
    tri.forEach((vertex, index) => {
      outputPositions.push(vertex.x, vertex.y, vertex.z)
      const id = ids[index]
      outputUvs.push(
        Math.min(1, Math.max(0, (uvs.getX(id) - minU) / (maxU - minU))),
        Math.min(1, Math.max(0, (maxV - uvs.getY(id)) / (maxV - minV))),
      )
    })
  }
  if (!outputPositions.length) return null
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(outputPositions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(outputUvs, 2))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

function MonitorScreen({ geometry: screenGeometry, onFocus, onHover, onTerminalPointer, bootStep, interactive, language }) {
  const english = language === 'en'
  const [command, setCommand] = useState('')
  const [history, setHistory] = useState([])
  const [historyIndex, setHistoryIndex] = useState(0)
  const [transcript, setTranscript] = useState([{ type: 'output', text: english ? ENGLISH_COPY.greeting : 'Digite help para listar os comandos.' }])
  const inputRef = useRef(null)
  const linkHitRegions = useRef([])
  const scrollRowCount = useRef(0)
  const scrollbarDrag = useRef(null)
  const [scrollOffset, setScrollOffset] = useState(0)
  const [visibleBootLines, setVisibleBootLines] = useState(0)
  const crtBooting = bootStep.startsWith('crt-')
  const screenTexture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 604
    canvas.height = 490
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.minFilter = LinearMipmapLinearFilter
    texture.magFilter = LinearFilter
    texture.generateMipmaps = true
    return texture
  }, [])
  useEffect(() => {
    if (!crtBooting) { setVisibleBootLines(0); return undefined }
    setVisibleBootLines(1)
    const interval = window.setInterval(() => {
      setVisibleBootLines((count) => Math.min(CRT_BOOT_LINES.length, count + 1))
    }, 300)
    return () => window.clearInterval(interval)
  }, [crtBooting])
  useEffect(() => {
    if (!interactive) return undefined
    const focusFrame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(focusFrame)
  }, [interactive, bootStep])
  useEffect(() => setScrollOffset(0), [transcript])
  useEffect(() => () => {
    screenTexture.dispose()
  }, [screenTexture])
  useEffect(() => {
    const canvas = screenTexture.image
    const context = canvas.getContext('2d')
    if (!context) return
    const scale = 2
    context.setTransform(scale, 0, 0, scale, 0, 0)
    const width = CRT_SCREEN_PIXEL_WIDTH
    const height = CRT_SCREEN_PIXEL_HEIGHT
    context.clearRect(0, 0, width, height)
    const roundedRect = (x, y, rectWidth, rectHeight, radius) => {
      context.beginPath()
      context.moveTo(x + radius, y)
      context.arcTo(x + rectWidth, y, x + rectWidth, y + rectHeight, radius)
      context.arcTo(x + rectWidth, y + rectHeight, x, y + rectHeight, radius)
      context.arcTo(x, y + rectHeight, x, y, radius)
      context.arcTo(x, y, x + rectWidth, y, radius)
      context.closePath()
    }
    roundedRect(0.5, 0.5, width - 1, height - 1, 4)
    context.fillStyle = '#030705'
    context.fill()
    context.strokeStyle = 'rgba(121,190,145,.48)'
    context.lineWidth = 1
    context.stroke()

    if (crtBooting) {
      context.save()
      context.beginPath()
      context.rect(1, 1, width - 2, height - 2)
      context.clip()
      context.fillStyle = '#a8d7a6'
      context.shadowColor = 'rgba(108,220,122,.65)'
      context.shadowBlur = 8
      context.font = '9px "DM Mono", Consolas, monospace'
      context.fillText(bootStep === 'crt-flicker' || bootStep === 'crt-post' ? 'PhoenixBIOS 4.0 Release 6.0' : bootStep === 'crt-grub' ? 'GNU GRUB version 0.97' : bootStep === 'crt-kernel' ? 'Linux 2.6.18.8' : 'INIT: system startup', 18, 28)
      CRT_BOOT_LINES.slice(Math.max(0, visibleBootLines - 10), visibleBootLines).forEach((line, index) => context.fillText(line, 18, 45 + index * 13))
      context.fillRect(18, Math.min(height - 20, 50 + Math.min(visibleBootLines, 10) * 13), 7, 10)
      context.restore()
      screenTexture.needsUpdate = true
      return
    }

    const titleGradient = context.createLinearGradient(0, 0, 0, 24)
    titleGradient.addColorStop(0, '#151a17')
    titleGradient.addColorStop(1, '#0b100d')
    context.fillStyle = titleGradient
    context.fillRect(1, 1, width - 2, 23)
    context.strokeStyle = 'rgba(139,180,147,.28)'
    context.beginPath()
    context.moveTo(1, 24.5)
    context.lineTo(width - 1, 24.5)
    context.stroke()
    ;['#bd7669', '#c3a86c', '#7cad7b'].forEach((color, index) => {
      context.beginPath()
      context.arc(15 + index * 11, 12, 3, 0, Math.PI * 2)
      context.fillStyle = color
      context.fill()
    })
    context.font = '8px "DM Mono", Consolas, monospace'
    context.fillStyle = '#87958a'
    context.textAlign = 'center'
    context.fillText('joaoramos@dev: ~', width / 2, 15)
    context.font = '11px Arial, sans-serif'
    context.fillStyle = '#6f7e72'
    context.fillText('\u00d7', width - 11, 15)
    context.textAlign = 'left'

    const rows = transcript.flatMap((item) => {
      if (item.type === 'command') return [{ text: `joaoramos@dev:~$ ${item.text}`, type: 'command' }]
      if (item.type === 'project') return [{ text: item.name, type: 'link', href: item.href }]
      if (item.type === 'link') return [{ text: `${item.label}: ${item.text}`, type: 'link', href: item.href }]
      return String(item.text).split('\n').map((text) => ({ text, type: 'output' }))
    })
    const maxTextWidth = width - 26
    const wrap = (row) => {
      const words = row.text.split(/\s+/)
      const lines = []
      let line = ''
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word
        if (line && context.measureText(candidate).width > maxTextWidth) {
          lines.push(line)
          line = word
        } else line = candidate
      }
      if (line) lines.push(line)
      return lines.map((text) => ({ ...row, text }))
    }
    context.font = '9px "DM Mono", Consolas, monospace'
    const wrappedRows = rows.flatMap(wrap)
    scrollRowCount.current = wrappedRows.length
    const maxOffset = Math.max(0, wrappedRows.length - TERMINAL_VISIBLE_ROWS)
    const end = Math.max(0, wrappedRows.length - Math.min(scrollOffset, maxOffset))
    const visibleRows = wrappedRows.slice(Math.max(0, end - TERMINAL_VISIBLE_ROWS), end)
    linkHitRegions.current = []
    context.save()
    context.beginPath()
    context.rect(1, 25, width - 2, height - 26)
    context.clip()
    context.shadowColor = 'rgba(108,190,122,.2)'
    context.shadowBlur = 4
    let y = 49
    visibleRows.forEach((row) => {
      context.fillStyle = row.type === 'command' ? '#e0e9dc' : row.type === 'link' ? '#82cb92' : '#b1c4b1'
      context.fillText(row.text, 13, y)
      const rowWidth = Math.min(maxTextWidth, context.measureText(row.text).width)
      if (row.type === 'link') {
        context.shadowBlur = 0
        context.strokeStyle = 'rgba(130,203,146,.4)'
        context.beginPath()
        context.moveTo(13, y + 2)
        context.lineTo(13 + rowWidth, y + 2)
        context.stroke()
        if (row.href) linkHitRegions.current.push({ x: 13, y: y - 10, width: rowWidth, height: 13, href: row.href })
        context.shadowBlur = 4
      }
      y += 13
    })
    y += 7
    const prompt = 'joaoramos@dev:~$ '
    context.fillStyle = '#82cb92'
    context.fillText(prompt, 13, y)
    const promptWidth = context.measureText(prompt).width
    context.fillStyle = '#e0e9dc'
    context.fillText(command, 13 + promptWidth, y)
    if (interactive) {
      const cursorX = 13 + promptWidth + context.measureText(command).width + 1
      context.fillStyle = '#9cd69a'
      context.fillRect(cursorX, y - 9, 6, 11)
    }
    context.restore()
    const thumbHeight = Math.min(TERMINAL_SCROLLBAR.height, Math.max(18, TERMINAL_SCROLLBAR.height * Math.min(1, TERMINAL_VISIBLE_ROWS / Math.max(1, wrappedRows.length))))
    const thumbTravel = TERMINAL_SCROLLBAR.height - thumbHeight
    const scrollProgress = maxOffset ? Math.min(1, scrollOffset / maxOffset) : 0
    const thumbY = TERMINAL_SCROLLBAR.y + (1 - scrollProgress) * thumbTravel
    context.fillStyle = 'rgba(25,42,31,.72)'
    context.fillRect(TERMINAL_SCROLLBAR.x, TERMINAL_SCROLLBAR.y, TERMINAL_SCROLLBAR.width, TERMINAL_SCROLLBAR.height)
    context.fillStyle = '#78a880'
    context.fillRect(TERMINAL_SCROLLBAR.x, thumbY, TERMINAL_SCROLLBAR.width, thumbHeight)
    screenTexture.needsUpdate = true
  }, [screenTexture, transcript, command, interactive, crtBooting, bootStep, visibleBootLines, scrollOffset, english])
  const runCommand = (value) => {
    const raw = value.trim().replace(/\\+$/, '')
    setCommand('')
    setHistoryIndex(0)
    if (!raw) return
    setHistory((items) => [raw, ...items.filter((item) => item !== raw)].slice(0, 30))
    const [verbRaw, ...args] = raw.split(/\s+/)
    const verb = verbRaw.toLowerCase()
    let output = []
    const commandEntry = { type: 'command', text: raw }
    const loadingId = `${verb}-${Date.now()}`
    const replaceLoading = (items) => items.flatMap((item) => item.id === loadingId ? output : [item])
    if (verb === 'help') output = (english ? ENGLISH_COPY.help : [
      'whoami',
      'whatido',
      'roles',
      'stats --user joaoramos-dev',
      'contact',
      'projects',
      'help',
    ]).map((text) => ({ type: 'output', text }))
    else if (verb === 'whoami') output = [{ type: 'output', text: 'Jo\u00e3o Pedro da Cunha Ramos' }]
    else if (verb === 'whatido') output = (english ? ENGLISH_COPY.work : [
      'Transformo dados empresariais desorganizados em software',
      'capaz de operar em produ\u00e7\u00e3o e aplico IA onde ela realmente',
      'economiza esfor\u00e7o.',
      'Mundos nascem de ideias; a qualidade de vida nasce da tecnologia.',
    ]).map((text) => ({ type: 'output', text }))
    else if (verb === 'roles') output = (english ? ENGLISH_COPY.roles : [
      'Engenheiro de Software',
      'Engenheiro de Dados',
      'Engenheiro de Intelig\u00eancia Artificial',
    ]).map((text) => ({ type: 'output', text: `\u203a ${text}` }))
    else if (verb === 'contact') output = [
      { type: 'link', label: english ? ENGLISH_COPY.phone : 'Telefone', text: '+55 21 96527-8738', href: 'tel:+5521965278738' },
      { type: 'link', label: 'Email', text: 'j.cunharamos@gmail.com', href: 'mailto:j.cunharamos@gmail.com' },
      { type: 'link', label: 'GitHub', text: 'github.com/joaoramos-dev', href: 'https://github.com/joaoramos-dev' },
      { type: 'link', label: 'LinkedIn', text: 'linkedin.com/in/joaoramos-dev', href: 'https://linkedin.com/in/joaoramos-dev' },
    ]
    else if (verb === 'projects') {
      setTranscript((items) => [...items, commandEntry, { type: 'output', text: english ? ENGLISH_COPY.projectLoading : 'Consultando reposit\u00f3rios p\u00fablicos\u2026', id: loadingId }])
      fetchPortfolioProjects().then((projects) => {
        output = projects.length
          ? projects.map((project) => ({
            type: 'project',
            name: project.name,
            href: project.url,
          }))
          : [{ type: 'output', text: english ? ENGLISH_COPY.projectEmpty : 'Nenhum reposit\u00f3rio p\u00fablico de projeto foi encontrado.' }]
      }).catch(() => {
        output = [{ type: 'output', text: english ? ENGLISH_COPY.githubError : 'N\u00e3o foi poss\u00edvel consultar o GitHub agora. Tente novamente em instantes.' }]
      }).finally(() => setTranscript(replaceLoading))
      return
    } else if (verb === 'stats') {
      const userIndex = args.indexOf('--user')
      const requestedUser = userIndex >= 0 ? args[userIndex + 1] : null
      if (requestedUser !== GITHUB_USERNAME) {
        output = [{ type: 'output', text: english ? ENGLISH_COPY.statsUsage : 'Uso: stats --user joaoramos-dev' }]
      } else {
        setTranscript((items) => [...items, commandEntry, { type: 'output', text: english ? ENGLISH_COPY.statsLoading : 'Carregando estat\u00edsticas atualizadas pelo GitHub Actions\u2026', id: loadingId }])
        fetchProfileStats().then((stats) => {
          const format = (value) => value === null ? (english ? ENGLISH_COPY.unavailable : 'n\u00e3o informado') : new Intl.NumberFormat(english ? 'en' : 'pt-BR').format(value)
          output = [
            { type: 'output', text: `${english ? ENGLISH_COPY.age : 'Idade'}: ${stats.age === null ? (english ? ENGLISH_COPY.unavailable : 'n\u00e3o informada') : `${format(stats.age)} ${english ? 'years' : 'anos'}`}` },
            { type: 'output', text: `${english ? ENGLISH_COPY.repositories : 'Reposit\u00f3rios'}: ${format(stats.repositories)}` },
            { type: 'output', text: `${english ? ENGLISH_COPY.commits : 'Commits'}: ${format(stats.commits)}` },
            { type: 'output', text: `${english ? ENGLISH_COPY.stars : 'Estrelas'}: ${format(stats.stars)}` },
            { type: 'output', text: `${english ? ENGLISH_COPY.lines : 'Linhas adicionadas'}: ${format(stats.linesAdded)}` },
            { type: 'output', text: english ? ENGLISH_COPY.statsUpdated : 'Atualiza\u00e7\u00e3o di\u00e1ria pelo GitHub Actions.' },
          ]
        }).catch(() => {
          output = [{ type: 'output', text: english ? ENGLISH_COPY.statsError : 'N\u00e3o foi poss\u00edvel carregar as estat\u00edsticas agora. Tente novamente em instantes.' }]
        }).finally(() => setTranscript(replaceLoading))
        return
      }
    } else output = [{ type: 'output', text: english ? ENGLISH_COPY.commandError(verbRaw) : `${verbRaw}: comando n\u00e3o encontrado. Digite help para ver as op\u00e7\u00f5es.` }]
    setTranscript((items) => [...items, commandEntry, ...output])
  }
  const screenPosition = rotateCrtPoint([0.32, 1.244, 0.4945])
  if (!screenGeometry) return null
  if (bootStep === 'off' || bootStep === 'breaker' || bootStep === 'lamp-flicker' || bootStep === 'lamp-on') return null
  return <>
    <mesh
      geometry={screenGeometry}
      onPointerEnter={() => { onTerminalPointer(true); onHover('computer') }}
      onPointerLeave={() => { onTerminalPointer(false); onHover(null) }}
      onPointerDown={(event) => {
        event.stopPropagation()
        if (!interactive) { onFocus('computer'); return }
        const point = event.uv
        const x = point ? point.x * CRT_SCREEN_PIXEL_WIDTH : -1
        const y = point ? (1 - point.y) * CRT_SCREEN_PIXEL_HEIGHT : -1
        if (x >= CRT_SCREEN_PIXEL_WIDTH - 12 && y >= TERMINAL_SCROLLBAR.y && y <= TERMINAL_SCROLLBAR.y + TERMINAL_SCROLLBAR.height) {
          const maxOffset = Math.max(0, scrollRowCount.current - TERMINAL_VISIBLE_ROWS)
          if (maxOffset > 0) {
            const thumbHeight = Math.min(TERMINAL_SCROLLBAR.height, Math.max(18, TERMINAL_SCROLLBAR.height * Math.min(1, TERMINAL_VISIBLE_ROWS / Math.max(1, scrollRowCount.current))))
            const thumbTravel = TERMINAL_SCROLLBAR.height - thumbHeight
            const currentProgress = Math.min(1, scrollOffset / maxOffset)
            const thumbY = TERMINAL_SCROLLBAR.y + (1 - currentProgress) * thumbTravel
            const grabOffset = y >= thumbY && y <= thumbY + thumbHeight ? y - thumbY : thumbHeight / 2
            scrollbarDrag.current = { grabOffset, thumbTravel, maxOffset }
            if (y < thumbY || y > thumbY + thumbHeight) {
              const progress = Math.max(0, Math.min(1, (y - TERMINAL_SCROLLBAR.y - grabOffset) / Math.max(1, thumbTravel)))
              setScrollOffset(Math.round((1 - progress) * maxOffset))
            }
            event.target.setPointerCapture(event.pointerId)
          }
          return
        }
        const hit = point && linkHitRegions.current.find((region) => {
          return x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height
        })
        if (hit?.href) {
          if (hit.href.startsWith('tel:') || hit.href.startsWith('mailto:')) window.location.href = hit.href
          else window.open(hit.href, '_blank', 'noopener,noreferrer')
          return
        }
        requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
      }}
      onPointerMove={(event) => {
        const drag = scrollbarDrag.current
        if (!drag || !event.uv) return
        event.stopPropagation()
        const y = (1 - event.uv.y) * CRT_SCREEN_PIXEL_HEIGHT
        const progress = Math.max(0, Math.min(1, (y - TERMINAL_SCROLLBAR.y - drag.grabOffset) / Math.max(1, drag.thumbTravel)))
        setScrollOffset(Math.round((1 - progress) * drag.maxOffset))
      }}
      onPointerUp={(event) => {
        if (!scrollbarDrag.current) return
        scrollbarDrag.current = null
        event.target.releasePointerCapture(event.pointerId)
      }}
      onPointerCancel={() => { scrollbarDrag.current = null }}
      onWheel={(event) => {
        event.stopPropagation()
        const direction = Math.sign(event.nativeEvent.deltaY)
        if (!direction) return
        setScrollOffset((offset) => Math.max(0, Math.min(Math.max(0, scrollRowCount.current - TERMINAL_VISIBLE_ROWS), offset - direction)))
      }}
    >
      <meshBasicMaterial map={screenTexture} toneMapped={false} side={DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
    </mesh>
    <Html transform position={screenPosition} rotation={[0, Math.PI / 2 + CRT_YAW, 0]} distanceFactor={0.5} pointerEvents="none" occlude={false} style={{ pointerEvents: 'none', opacity: 0 }} zIndexRange={[16777271, 0]}>
      <form style={{ width: 1, height: 1 }} onSubmit={(event) => { event.preventDefault(); runCommand(inputRef.current?.value ?? command) }}>
        <input ref={inputRef} aria-label={english ? 'Terminal command' : 'Comando do terminal'} disabled={!interactive} value={command} onChange={(event) => setCommand(event.target.value)} onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            const nextIndex = event.key === 'ArrowUp' ? Math.min(historyIndex + 1, history.length) : Math.max(historyIndex - 1, 0)
            setHistoryIndex(nextIndex)
            setCommand(nextIndex === 0 ? '' : history[nextIndex - 1] || '')
          } else if (event.key === 'Tab') {
            event.preventDefault()
            const candidates = ['whoami', 'whatido', 'roles', 'stats --user joaoramos-dev', 'contact', 'projects', 'help']
            const match = candidates.find((item) => item.startsWith(command.toLowerCase()))
            if (match) setCommand(match)
          } else if (event.key === 'c' && event.ctrlKey) {
            event.preventDefault()
            setTranscript((items) => [...items, { type: 'command', text: `${command} ^C` }])
            setCommand('')
          }
        }} autoComplete="off" spellCheck="false" />
      </form>
      <div aria-live="polite" aria-label={english ? ENGLISH_COPY.terminalOutput : 'Sa\u00edda do terminal'} style={{ position: 'fixed', left: -10000, top: -10000, width: 1, height: 1, overflow: 'hidden' }}>
        {transcript.map((item, index) => <span key={`${index}-${item.text || item.name || item.label}`}>{item.text || item.name || item.label}</span>)}
      </div>
    </Html>
  </>
}
function AssetModel({ onFocus, onHover, hoveredObject, onLoaded, interactionsEnabled, animate, bootStep, bootStartedAt, terminalPointer, focus, language }) {
  const { scene } = useGLTF(DESK_MODEL_URL)
  const { scene: crtAssetScene } = useGLTF(CRT_MODEL_URL)
  const { scene: muralPropsScene } = useGLTF(MURAL_CASE_PROPS_URL)
  const { scene: lampAssetScene } = useGLTF(REVISED_LAMP_MODEL_URL)
  const { gl, scene: rootScene, camera } = useThree()
  const model = useMemo(() => {
    const clone = scene.clone(true)
    const anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy())
    clone.traverse((node) => {
      if (!node.isMesh) return
      const isLampBulbPart = node.name.startsWith('Portfolio_Lamp_Bulb_') || node.name === 'Portfolio_Lamp_Filament'
      const isMonitor = node.name === 'Monitor'
      node.castShadow = !isLampBulbPart
      node.receiveShadow = !isLampBulbPart && !isMonitor
      node.material = Array.isArray(node.material)
        ? node.material.map((material) => material.clone())
        : node.material.clone()
      const materials = Array.isArray(node.material) ? node.material : [node.material]
      for (const material of materials) {
        if (isMonitor && material.normalMap) {
          material.normalMap = null
          material.needsUpdate = true
        }
        if (node.name === 'PinBoard') {
          material.emissive?.set('#6b3c17')
          material.emissiveIntensity = 0.26
          material.needsUpdate = true
        }
        if (['Computer', 'Monitor', 'Keyboard', 'Computer_Mouse'].includes(node.name) && material.name === 'M_Computer_2048') {
          material.color.set('#d3b993')
        }
        for (const key of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
          const texture = material[key]
          if (!texture) continue
          texture.colorSpace = key === 'map' || key === 'emissiveMap' ? SRGBColorSpace : NoColorSpace
          texture.generateMipmaps = true
          texture.minFilter = LinearMipmapLinearFilter
          texture.magFilter = LinearFilter
          if (texture.anisotropy !== anisotropy) {
            texture.anisotropy = anisotropy
            texture.needsUpdate = true
          }
        }
      }
    })
    const lampRoot = clone.getObjectByName('Lamp01')
    if (lampRoot) lampRoot.visible = false
    for (const name of ['Monitor', 'Computer']) {
      const previousCrtPart = clone.getObjectByName(name)
      if (previousCrtPart) previousCrtPart.visible = false
    }
    for (const name of ['Portfolio_Lamp_Bulb_Base', 'Portfolio_Lamp_Bulb_Glass', 'Portfolio_Lamp_Filament']) {
      const bulbPart = clone.getObjectByName(name)
      if (bulbPart) bulbPart.visible = false
    }
    return clone
  }, [scene, gl])
  const crtModel = useMemo(() => {
    const clone = crtAssetScene.clone(true)
    clone.traverse((node) => {
      if (!node.isMesh) return
      const source = model.getObjectByName(node.name)
      if (source?.isMesh) node.material = source.material
      node.castShadow = true
      node.receiveShadow = node.name !== 'Monitor'
    })
    return clone
  }, [crtAssetScene, model])
  const screenGeometry = useMemo(() => buildCrtScreenGeometry(crtModel), [crtModel])
  const lampModel = useMemo(() => {
    const clone = lampAssetScene.clone(true)
    clone.position.z -= LAMP_TABLE_INSET
    clone.traverse((node) => {
      if (!node.isMesh) return
      const source = model.getObjectByName(node.name)
      if (source?.isMesh && source.material) {
        node.material = source.material
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        for (const material of materials) {
          if (node.name === 'Portfolio_Lamp_Bulb_Base') {
            material.metalness = 1
            material.roughness = Math.max(material.roughness, 0.28)
          }
        }
      }
      node.castShadow = true
      node.receiveShadow = node.name !== 'Portfolio_Lamp_Bulb_Glass' && node.name !== 'Portfolio_Lamp_Filament'
    })
    return clone
  }, [lampAssetScene, model])
  const muralPropsModel = useMemo(() => {
    const clone = muralPropsScene.clone(true)
    const ownedMaterials = []
    clone.traverse((node) => {
      if (!node.isMesh) return
      node.castShadow = true
      node.receiveShadow = true
      const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material]
      const copies = sourceMaterials.map((material) => {
        const copy = material.clone()
        ownedMaterials.push(copy)
        if (copy.name.endsWith('_Content')) {
          const kind = copy.name.includes('Header') ? 'header' : copy.name.includes('Evidence_01') ? 'evidence-01' : copy.name.includes('Evidence_02') ? 'evidence-02' : 'evidence-03'
          copy.map = createCaseCardTexture(kind)
          copy.color.set('#ffffff')
          copy.roughness = 0.94
          copy.needsUpdate = true
        }
        return copy
      })
      node.material = Array.isArray(node.material) ? copies : copies[0]
    })
    clone.userData.ownedMaterials = ownedMaterials
    return clone
  }, [muralPropsScene])
  useEffect(() => () => {
    screenGeometry?.dispose()
  }, [screenGeometry])
  useEffect(() => () => {
    muralPropsModel.userData.ownedMaterials?.forEach((material) => {
      material.map?.dispose()
      material.dispose()
    })
  }, [muralPropsModel])
  const focusObjects = useMemo(() => {
    const mural = model.getObjectByName('PinBoard')
    const muralMeshes = []
    const computerMeshes = []
    mural?.traverse((node) => { if (node.isMesh) muralMeshes.push(node) })
    for (const name of ['Monitor', 'Computer']) {
      crtModel.getObjectByName(name)?.traverse((node) => { if (node.isMesh) computerMeshes.push(node) })
    }
    return {
      computer: computerMeshes,
      mural: muralMeshes,
      photo: model.getObjectByName('PhotoFrame_10x15'),
    }
  }, [model, crtModel])
  const lampBulbAnchor = lampModel.getObjectByName('Portfolio_Lamp_Bulb_Assembly')
  useEffect(() => {
    let canceled = false
    let secondFrame = 0
    let firstFrame = 0
    const revealOnNextFrames = () => {
      if (canceled) return
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => { if (!canceled) onLoaded() })
      })
    }
    const warmup = typeof gl.compileAsync === 'function' ? gl.compileAsync(rootScene, camera) : Promise.resolve()
    warmup.then(revealOnNextFrames, revealOnNextFrames)
    return () => {
      canceled = true
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
    }
  }, [scene, crtAssetScene, muralPropsScene, lampAssetScene, onLoaded, gl, rootScene, camera])
  useEffect(() => {
    if (!hoveredObject) return undefined
    const target = focusObjects[hoveredObject]
    const roots = Array.isArray(target) ? target : [target]
    const previous = []
    roots.forEach((root) => root?.traverse((node) => {
      if (!node.isMesh) return
      const materials = Array.isArray(node.material) ? node.material : [node.material]
      materials.forEach((material) => {
        if (!material.emissive) return
        previous.push({ material, color: material.emissive.clone(), intensity: material.emissiveIntensity })
        material.emissive.set('#c2a66d')
        material.emissiveIntensity = 0.28
      })
    }))
    return () => previous.forEach(({ material, color, intensity }) => {
      material.emissive.copy(color)
      material.emissiveIntensity = intensity
    })
  }, [hoveredObject, focusObjects])
  return <>
    <primitive object={model} />
    <primitive object={crtModel} />
    <MonitorScreen geometry={screenGeometry} onFocus={onFocus} onHover={onHover} onTerminalPointer={(active) => { terminalPointer.current = active }} bootStep={bootStep} interactive={focus === 'computer' && bootStep === 'ready'} language={language} />
    <primitive object={lampModel} />
    <DeskLampLight bulbAnchor={lampBulbAnchor} animate={animate} bootStep={bootStep} bootStartedAt={bootStartedAt} />
    <primitive object={muralPropsModel} />
    <Hotspot position={[0.08, 1.12, 0.476]} size={[0.7, 0.74, 0.72]} focus="computer" onFocus={onFocus} onHover={onHover} enabled={interactionsEnabled} terminalPointer={terminalPointer} />
    <Hotspot position={[-0.12, 1.31, 1.38]} size={[0.09, 0.62, 0.82]} focus="mural" onFocus={onFocus} onHover={onHover} enabled={interactionsEnabled} terminalPointer={terminalPointer} />
    <Hotspot position={[-0.03, 0.82, 1.12]} size={[0.24, 0.27, 0.14]} focus="photo" onFocus={onFocus} onHover={onHover} enabled={interactionsEnabled} terminalPointer={terminalPointer} />
  </>
}

class ModelErrorBoundary extends React.Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function DeskScene({ language = 'pt-BR' }) {
  const [focus, setFocus] = useState('overview')
  const [hoveredObject, setHoveredObject] = useState(null)
  const terminalPointer = useRef(false)
  const [cameraAnimating, setCameraAnimating] = useState(false)
  const cameraTransitionTimer = useRef(null)
  const [shouldLoadModel, setShouldLoadModel] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [bootStep, setBootStep] = useState('off')
  const bootStartedAt = useRef(0)
  const bootSequenceStarted = useRef(false)
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const markSceneReady = useCallback(() => setSceneReady(true), [])
  // Adaptive resolution: full quality where the GPU keeps up, lower pixel ratio and
  // cheaper smoke only on machines that cannot hold a steady frame rate.
  const [dpr, setDpr] = useState(MAX_DPR)
  const lowQuality = dpr < MAX_DPR
  const lowerQuality = useCallback(() => setDpr((value) => Math.max(MIN_DPR, value - 0.25)), [])
  const raiseQuality = useCallback(() => setDpr((value) => Math.min(MAX_DPR, value + 0.25)), [])
  const changeFocus = useCallback((nextFocus) => {
    if (nextFocus === focus) return
    if (cameraTransitionTimer.current) window.clearTimeout(cameraTransitionTimer.current)
    setHoveredObject(null)
    setFocus(nextFocus)
    if (reducedMotion) { setCameraAnimating(false); return }
    setCameraAnimating(true)
    cameraTransitionTimer.current = window.setTimeout(() => setCameraAnimating(false), 2050)
  }, [focus, reducedMotion])
  useEffect(() => () => {
    if (cameraTransitionTimer.current) window.clearTimeout(cameraTransitionTimer.current)
  }, [])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePreference = () => setReducedMotion(preference.matches)
    updatePreference()
    preference.addEventListener('change', updatePreference)
    return () => preference.removeEventListener('change', updatePreference)
  }, [])
  useEffect(() => {
    setShouldLoadModel(true)
  }, [])
  useEffect(() => {
    if (!sceneReady) return undefined
    if (reducedMotion) { bootSequenceStarted.current = true; setBootStep('ready'); return undefined }
    if (bootSequenceStarted.current) return undefined
    bootSequenceStarted.current = true
    bootStartedAt.current = performance.now()
    setBootStep('breaker')
    void playStartupSound()
    const timers = [
      window.setTimeout(() => {
        bootStartedAt.current = performance.now()
        setBootStep('lamp-flicker')
      }, 850),
      window.setTimeout(() => setBootStep('lamp-on'), 2550),
      window.setTimeout(() => setBootStep('crt-flicker'), 3050),
      window.setTimeout(() => setBootStep('crt-post'), 3550),
      window.setTimeout(() => setBootStep('crt-grub'), 4350),
      window.setTimeout(() => setBootStep('crt-kernel'), 5100),
      window.setTimeout(() => setBootStep('crt-services'), 6500),
      window.setTimeout(() => setBootStep('ready'), 8800),
    ]
    return () => timers.forEach(window.clearTimeout)
  }, [sceneReady, reducedMotion])
  useEffect(() => {
    const handleKey = (event) => { if (event.key === 'Escape') changeFocus('overview') }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [changeFocus])
  const detail = (language === 'en' ? ENGLISH_COPY : FOCUS_DETAILS)[focus] || null
  const roomPower = bootStep.startsWith('crt-') ? 0.78 : ({ off: 0.012, breaker: 0.02, 'lamp-flicker': 0.12, 'lamp-on': 0.35, ready: 1 })[bootStep]
  const smokeEnabled = !['off', 'breaker'].includes(bootStep)
  return <div className={`desk-scene boot-${bootStep}`}>
    <div className="scene-renderer">
    {/* antialias is off on the canvas because the EffectComposer below already renders through its own multisampled buffer. */}
    <Canvas frameloop={reducedMotion ? 'demand' : 'always'} shadows={false} dpr={dpr} camera={{ position: CAMERA_VIEWS.overview.position, fov: 34, near: 0.1, far: 40 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }} onCreated={({ gl }) => { gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1 }}>
      <PerformanceMonitor onDecline={lowerQuality} onIncline={raiseQuality} flipflops={4} />
      <color attach="background" args={['#100b08']} />
      <fog attach="fog" args={['#100b08', 8, 18]} />
      <ambientLight intensity={0.08 * roomPower} color="#d9bd99" />
      <directionalLight position={[-2, 4, 2]} intensity={0.12 * roomPower} color="#dfc9aa" />
      <directionalLight position={[3, 3, -2]} intensity={0.015 * roomPower} color="#a39d88" />
      <pointLight position={[0.48, 1.22, 0.58]} intensity={0.025 * roomPower} distance={0.8} decay={2} color="#74c6a2" />
      <pointLight position={[0.45, 1.3, 1.15]} intensity={1.6 * roomPower} distance={1.45} decay={2} color="#ffcc91" />
      <Environment resolution={128} background={false} environmentIntensity={0.12 * roomPower}>
        <Lightformer form="rect" intensity={0.8} color="#ffddb3" position={[-2, 3, 2]} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={0.06} color="#c1ad89" position={[3, 2, -1]} scale={[3, 3, 1]} />
      </Environment>
      <mesh position={[-0.2, 1.42, 1.16]} rotation={[0, Math.PI / 2, 0]} receiveShadow><planeGeometry args={[3.6, 2.9]} /><meshStandardMaterial color="#211813" roughness={0.97} /></mesh>
      <mesh position={[0, 0.006, 0.75]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[200, 200]} /><meshStandardMaterial color="#100d0b" roughness={0.96} /></mesh>
      <CameraDirector focus={focus} reducedMotion={reducedMotion} />
      {/* The scene is static, so the contact shadow is baked once after the models load instead of re-rendering the whole scene every frame. */}
      <ContactShadows key={sceneReady ? 'ready' : 'loading'} frames={1} position={[0, 0.006, 0.8]} opacity={0.42 * roomPower} scale={4} blur={2.2} far={2} />
      <ModelErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          {shouldLoadModel && <AssetModel onFocus={changeFocus} onHover={focus === 'overview' ? setHoveredObject : () => {}} hoveredObject={focus === 'overview' ? hoveredObject : null} onLoaded={markSceneReady} interactionsEnabled={sceneReady && !cameraAnimating && focus === 'overview'} animate={!reducedMotion} bootStep={bootStep} bootStartedAt={bootStartedAt} terminalPointer={terminalPointer} focus={focus} language={language} />}
        </Suspense>
      </ModelErrorBoundary>
      <SmokePlume position={[-0.034, 0.819, 1.436]} rise={0.36} width={0.15} opacity={0.72} color="#c2beb8" animate={!reducedMotion} active={smokeEnabled} fillDuration={7} lowQuality={lowQuality} />
      <SmokePlume position={[0.49, 0.78, 1.61]} opacity={0.62} animate={!reducedMotion} active={smokeEnabled} fillDuration={8.5} startDelay={0.65} lowQuality={lowQuality} />
      <EffectComposer multisampling={2}><Bloom intensity={0.2} luminanceThreshold={1.1} luminanceSmoothing={0.6} /><Vignette eskil={false} offset={0.2} darkness={0.68} /></EffectComposer>
    </Canvas>
    </div>
    {focus !== 'overview' && <aside className="focus-panel" aria-live="polite">
      <div><span className="focus-kicker">{language === 'en' ? ENGLISH_COPY.investigation : 'PONTO DE INVESTIGA\u00c7\u00c3O'}</span><h2>{detail?.title}</h2><p>{detail?.text}</p></div>
      <button onClick={() => changeFocus('overview')}>{language === 'en' ? ENGLISH_COPY.back : '\u2190 Voltar \u00e0 mesa'} <kbd>Esc</kbd></button>
    </aside>}
  </div>
}
