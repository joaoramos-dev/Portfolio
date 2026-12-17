import { ShaderChunk } from 'three'
import { PASSING_TRAIN, WINDOW } from '../../config/scene.js'

// A train passing between the street light and the window. The key light only reaches the back
// wall through the window, and its shadow map is rendered once, so the moving shadow is drawn
// in the wall's shader instead: the train's outline, in wall coordinates, masks the key light
// (the blind slats still come from the shadow map). Pure apart from the shared uniform.

const { car, window: pane, speed, cars, blur, softness, glass, darkness } = PASSING_TRAIN

/** Share of the street light that comes and goes as the windows pass a point of the wall. */
export const WINDOW_FLICKER = darkness * glass * Math.min(1, (pane.pitch - pane.width) / blur)
/** Length of one car including the gap behind it, and of the whole train (metres on the wall). */
export const CAR_LENGTH = car.gap + 2 * car.endWall + car.windows * pane.pitch
export const TRAIN_LENGTH = CAR_LENGTH * cars

// The train runs towards -z (left to right on screen), from one edge of the lit band to the other.
const [BAND_END, BAND_START] = WINDOW.wallBand.z
const MARGIN = 0.3
const ENTRY = BAND_START + MARGIN
const EXIT = BAND_END - MARGIN - TRAIN_LENGTH

/** Seconds the train takes to cross the lit band. */
export const PASS_SECONDS = (ENTRY - EXIT) / speed

/** Nose position (z on the wall) while no train is passing. */
export const TRAIN_AWAY = 1e3

const trainNose = { value: TRAIN_AWAY }

export function setTrainNose(z) {
  trainNose.value = z
}

/**
 * Random timetable: next(seconds, hold) returns the nose position, or TRAIN_AWAY between trains.
 * While `hold` is true no new train sets off; one already passing finishes.
 */
export function createTimetable({ firstWait, wait } = PASSING_TRAIN, random = Math.random) {
  const between = ([low, high]) => low + (high - low) * random()
  let waiting = between(firstWait)
  let nose = null
  return (seconds, hold = false) => {
    if (nose === null) {
      if (hold) return TRAIN_AWAY
      waiting -= seconds
      if (waiting > 0) return TRAIN_AWAY
      nose = ENTRY
      return nose
    }
    nose -= speed * seconds
    if (nose > EXIT) return nose
    nose = null
    waiting = between(wait)
    return TRAIN_AWAY
  }
}

const glsl = (value) => value.toFixed(4)

const VERTEX_PARS = '\nvarying vec2 vWallPoint;'
const VERTEX = '\n\tvWallPoint = ( modelMatrix * vec4( position, 1.0 ) ).zy;'

const FRAGMENT_PARS = `
uniform float trainNose;
varying vec2 vWallPoint;
// Coverage of a strip (distance to its centre, half width) smeared along the track.
float trainStrip( float offset, float halfWidth ) {
\tconst float reach = ${glsl(blur / 2)};
\treturn max( 0.0, min( offset + reach, halfWidth ) - max( offset - reach, -halfWidth ) ) / ${glsl(blur)};
}
// The same across the track, where only the penumbra softens the edges.
float trainBand( float height, float low, float high ) {
\treturn smoothstep( low - ${glsl(softness)}, low + ${glsl(softness)}, height ) * ( 1.0 - smoothstep( high - ${glsl(softness)}, high + ${glsl(softness)}, height ) );
}
float trainShadow() {
\tfloat along = vWallPoint.x - trainNose;
\tif ( along < -${glsl(MARGIN)} || along > ${glsl(TRAIN_LENGTH + MARGIN)} ) return 0.0;
\tfloat height = vWallPoint.y;
\t// Car body, with a raked nose and the gaps between cars.
\tfloat nose = 0.25 * smoothstep( ${glsl(pane.y[0])}, ${glsl(car.roof)}, height );
\tfloat body = trainStrip( along - 0.5 * ( ${glsl(TRAIN_LENGTH)} + nose ), 0.5 * ( ${glsl(TRAIN_LENGTH)} - nose ) );
\tfloat coupling = clamp( floor( along / ${glsl(CAR_LENGTH)} + 0.5 ), 1.0, ${glsl(cars - 1)} );
\tbody *= 1.0 - trainStrip( along - coupling * ${glsl(CAR_LENGTH)}, ${glsl(car.gap / 2)} );
\tbody *= trainBand( height, ${glsl(car.floor)}, ${glsl(car.roof)} );
\t// One long row of glass per car, divided by pillars.
\tfloat inCar = along - clamp( floor( along / ${glsl(CAR_LENGTH)} ), 0.0, ${glsl(cars - 1)} ) * ${glsl(CAR_LENGTH)};
\tfloat slot = ( inCar - ${glsl(car.gap / 2 + car.endWall)} ) / ${glsl(pane.pitch)};
\tfloat pillar = clamp( floor( slot + 0.5 ), 1.0, ${glsl(car.windows - 1)} );
\tfloat glass = trainStrip( inCar - ${glsl(CAR_LENGTH / 2)}, ${glsl((car.windows * pane.pitch - (pane.pitch - pane.width)) / 2)} );
\tglass *= 1.0 - trainStrip( ( slot - pillar ) * ${glsl(pane.pitch)}, ${glsl((pane.pitch - pane.width) / 2)} );
\tglass *= trainBand( height, ${glsl(pane.y[0])}, ${glsl(pane.y[1])} ) * ${glsl(glass)};
\t// Two bogies per car, each with a pair of wheels under a side frame.
\tfloat bogie = abs( inCar - ${glsl(CAR_LENGTH / 2)} ) - ${glsl(CAR_LENGTH / 2 - 0.6)};
\tfloat rise = height - ${glsl(car.floor - 0.05)};
\tfloat chord = sqrt( max( 0.0, 0.011 - rise * rise ) );
\tfloat under = trainStrip( bogie, 0.36 ) * trainBand( height, ${glsl(car.floor - 0.06)}, ${glsl(car.floor + 0.05)} );
\tunder = max( under, trainStrip( abs( bogie ) - 0.26, chord ) );
\treturn max( body * ( 1.0 - glass ), under ) * ${glsl(darkness)};
}`
const LIGHT_LINE = 'getDirectionalLightInfo( directionalLight, directLight );'

/** Shader patch for the wall material (material.userData.shaderPatch, see lib/lightmap/registry.js). */
export const PASSING_TRAIN_PATCH = {
  key: 'passing-train',
  apply(shader) {
    shader.uniforms.trainNose = trainNose
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_PARS}`)
      .replace(
        '#include <lights_fragment_begin>',
        ShaderChunk.lights_fragment_begin.replace(LIGHT_LINE, `${LIGHT_LINE}\n\t\tdirectLight.color *= 1.0 - trainShadow();`),
      )
  },
}
