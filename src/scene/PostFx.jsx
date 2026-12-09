import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'

/** Subtle bloom on the brightest highlights plus a vignette. Renders through its own multisampled buffer. */
export default function PostFx() {
  return (
    <EffectComposer multisampling={2}>
      <Bloom intensity={0.2} luminanceThreshold={1.1} luminanceSmoothing={0.6} />
      <Vignette eskil={false} offset={0.2} darkness={0.68} />
    </EffectComposer>
  )
}
