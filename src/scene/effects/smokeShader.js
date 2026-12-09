// Volumetric smoke: the fragment shader raymarches value noise inside the plume's bounding
// box (uBoundsMin/uBoundsMax), shaped as a rising, widening and drifting column.

export const SMOKE_VERTEX_SHADER = `
  varying vec3 vWorldPosition;
  void main() {
    vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vWorldPosition = worldPosition;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
  }
`

export const SMOKE_FRAGMENT_SHADER = `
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
