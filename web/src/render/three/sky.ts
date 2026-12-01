/** Gradient sky dome and static star field. */
import * as THREE from 'three';

import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { RenderThemeTokens } from '../../theme/config';

const { sky: SKY, stars: STARS, sunriseWaves: WAVES } = RIDE_RENDER_CONFIG;

export interface SkyScene {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
}

function createSkyMaterial(theme: RenderThemeTokens): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(theme.skyTop) },
      horizonColor: { value: new THREE.Color(theme.skyHorizon) },
      groundColor: { value: new THREE.Color(theme.skyGround) },
      waveProgress: {
        value: new Float32Array(WAVES.maxWaves).fill(-1),
      },
    },
    vertexShader: `
      varying vec3 vPosition;
      void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform float waveProgress[${WAVES.maxWaves}];
      void main() {
        float h = normalize(vPosition).y;
        float u = normalize(vPosition).x;
        vec3 sky = mix(horizonColor, topColor, smoothstep(0.0, ${SKY.topRamp.toFixed(2)}, h));
        vec3 color = mix(groundColor, sky, smoothstep(${SKY.groundRampLow.toFixed(2)}, ${SKY.groundRampHigh.toFixed(2)}, h));
        float glow = exp(-pow(h / ${SKY.glowDivisor.toFixed(2)}, ${SKY.glowExponent.toFixed(1)})) * ${SKY.glowStrength.toFixed(2)} * step(0.0, h);
        color += horizonColor * glow * ${SKY.glowMultiplier.toFixed(2)};

        for (int i = 0; i < ${WAVES.maxWaves}; i++) {
          float progress = waveProgress[i];
          if (progress >= 0.0 && progress <= 1.0) {
            float centre = progress * ${WAVES.maxHeight.toFixed(3)};
            float ripple = sin(u * ${WAVES.frequency.toFixed(1)} + progress * 7.0 + float(i) * 1.7) * ${WAVES.amplitude.toFixed(3)};
            float distance = h - centre - ripple;
            float band = exp(-pow(distance / ${WAVES.bandWidth.toFixed(3)}, 2.0));
            float core = exp(-pow(distance / ${WAVES.coreWidth.toFixed(3)}, 2.0));
            float fade = pow(max(0.0, 1.0 - progress), 1.35);
            color += horizonColor * (band * ${WAVES.bandStrength.toFixed(2)} + core * ${WAVES.coreStrength.toFixed(2)}) * fade * step(0.0, h);
          }
        }
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

function createStars(theme: RenderThemeTokens): THREE.Points {
  const positions = new Float32Array(STARS.count * 3);
  for (let i = 0; i < STARS.count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * STARS.xSpread;
    positions[i * 3 + 1] = STARS.yMin + Math.random() * STARS.ySpread;
    positions[i * 3 + 2] = (Math.random() + STARS.zOffset) * STARS.zSpread;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: theme.star,
    size: STARS.size,
    sizeAttenuation: true,
    fog: false,
  });
  return new THREE.Points(geometry, material);
}

export function createSky(theme: RenderThemeTokens): SkyScene {
  const material = createSkyMaterial(theme);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(
      SKY.radius,
      SKY.widthSegments,
      SKY.heightSegments,
    ),
    material,
  );
  sky.frustumCulled = false;

  const group = new THREE.Group();
  group.add(sky, createStars(theme));
  return { group, material };
}
