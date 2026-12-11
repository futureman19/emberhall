import {
  type BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  type Material,
  NearestFilter,
  RGBAFormat,
  UnsignedByteType,
  type Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

let cachedGradientMap: DataTexture | null = null;
let cachedContactShadowMap: DataTexture | null = null;
let cachedWarmPoolMap: DataTexture | null = null;
const chamferGeometryCache = new Map<string, BufferGeometry>();

/**
 * Shared 64x64 soft radial contact-shadow texture (dark warm umber center fading
 * smoothly to transparent). Anchors characters, fauna, props, and trunks to the
 * ground without full-screen post-processing AO.
 */
export function getContactShadowTexture(): DataTexture {
  if (cachedContactShadowMap) return cachedContactShadowMap;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const falloff = Math.pow(1 - r * r, 2.2);
      const i = (y * size + x) * 4;
      data[i] = 24;
      data[i + 1] = 20;
      data[i + 2] = 16;
      data[i + 3] = Math.round(falloff * 185);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedContactShadowMap = tex;
  return tex;
}

/**
 * Shared 64x64 warm amber light-pool radial texture (golden core fading softly
 * to transparent) for dusk/night windows, doorways, lanterns, and campfires.
 */
export function getWarmLightPoolTexture(): DataTexture {
  if (cachedWarmPoolMap) return cachedWarmPoolMap;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const core = Math.pow(1 - r, 1.85);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = Math.round(176 + core * 54);
      data[i + 2] = Math.round(82 + core * 68);
      data[i + 3] = Math.round(core * 215);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedWarmPoolMap = tex;
  return tex;
}

/**
 * Computes dusk/night warm light-pool intensity in [0, 1] from simulation hour,
 * with smooth dawn (05:15–06:45) and dusk (17:15–19:15) transitions.
 */
export function duskNightWarmth(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19.25 || h < 5.25) return 1;
  if (h >= 17.25 && h < 19.25) {
    const t = (h - 17.25) / 2.0;
    return t * t * (3 - 2 * t);
  }
  if (h >= 5.25 && h < 6.75) {
    const t = 1 - (h - 5.25) / 1.5;
    return t * t * (3 - 2 * t);
  }
  return 0;
}

/**
 * Shared 1-segment chamfered RoundedBoxGeometry cache keyed by scale.
 * Softens harsh cube seams and catches directional sunlight while keeping
 * triangle counts tight and fused-voxel SPECS footprints exact.
 */
export function getChamferedBlockGeometry(scale: number, chamferRatio = 0.085): BufferGeometry {
  const key = `${scale.toFixed(4)}:${chamferRatio.toFixed(4)}`;
  const hit = chamferGeometryCache.get(key);
  if (hit) return hit;
  const geo = new RoundedBoxGeometry(scale, scale, scale, 1, scale * chamferRatio);
  chamferGeometryCache.set(key, geo);
  return geo;
}

/**
 * Deterministic warm/cool per-voxel tonal multiplier around white (#ffffff)
 * so instanced blocks keep `material.color` as their base tint while breaking
 * up flat cube walls into hand-laid masonry and timber grain.
 */
export function sampleVoxelTone(p: Vector3, out: Color, amplitude = 0.075): Color {
  const hx = Math.imul(Math.round(p.x * 4), 374761393);
  const hy = Math.imul(Math.round(p.y * 4), 668265263);
  const hz = Math.imul(Math.round(p.z * 4), 1274126177);
  let h = (hx ^ hy ^ hz) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  const u = h / 4294967295; // [0, 1]
  const v = (((h >>> 8) ^ (h * 7)) >>> 0) / 4294967295;
  const shift = (u - 0.5) * 2 * amplitude; // [-amp, +amp]
  const warm = (v - 0.5) * 2 * (amplitude * 0.45);
  return out.setRGB(
    Math.max(0.75, Math.min(1.22, 1 + shift + warm)),
    Math.max(0.75, Math.min(1.2, 1 + shift + warm * 0.35)),
    Math.max(0.75, Math.min(1.2, 1 + shift - warm * 0.65)),
  );
}

/**
 * Shared 4-band cel/toon gradient map (NearestFilter) for stylized Three.js
 * materials. Keeps shadow bands crisp and readable at isometric/orbit distance.
 */
export function getToonGradientMap(): DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  // 4-step warm cel ramp: deep shadow -> mid shadow -> lit -> bright highlight
  const data = new Uint8Array([
    108, 108, 108, 255,
    168, 168, 168, 255,
    224, 224, 224, 255,
    255, 255, 255, 255,
  ]);
  const tex = new DataTexture(data, 4, 1, RGBAFormat, UnsignedByteType);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

/**
 * Computes a gentle, frame-rate-independent pulse factor in [0, 1] for
 * interactive prop highlights and attachment indicators.
 */
export function interactivePulse(timeSeconds: number, phaseOffset = 0): number {
  return 0.5 + 0.5 * Math.sin(timeSeconds * 3.2 + phaseOffset);
}

/**
 * Injects a warm sun-side Fresnel rim highlight into MeshToonMaterial /
 * MeshStandardMaterial so sculpted character silhouettes pop cleanly against
 * grass, timber, and dusk lighting at orbit camera distance.
 */
export function applyFresnelRimHighlight(material: Material | null | undefined, rimHex = "#ffe8b6", strength = 0.34): void {
  if (!material || material.userData.fresnelRimApplied) return;
  material.userData.fresnelRimApplied = true;
  const rimCol = new Color(rimHex);
  material.customProgramCacheKey = () => `emberhall-cel-fresnel-rim-v2-${rimHex}-${strength.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimStrength = { value: strength };
    shader.fragmentShader = `uniform vec3 uRimColor;\nuniform float uRimStrength;\n${shader.fragmentShader}`
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        // Quantize direct diffuse into soft 4-band cel shading while preserving MeshStandardMaterial
        float directLuma = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        if (directLuma > 0.0001) {
          float celBand = floor(clamp(directLuma * 1.45, 0.0, 0.999) * 4.0) / 3.0;
          float celScale = mix(1.0, (0.38 + celBand * 0.72) / max(directLuma, 0.05), 0.42);
          reflectedLight.directDiffuse *= clamp(celScale, 0.55, 1.32);
        }`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#ifdef USE_NORMALMAP
        vec3 rimNormal = normalize(normal);
        #else
        vec3 rimNormal = normalize(vNormal);
        #endif
        vec3 rimView = normalize(vViewPosition);
        float fresnel = pow(1.0 - clamp(abs(dot(rimNormal, rimView)), 0.0, 1.0), 2.6);
        float topBias = clamp(rimNormal.y * 0.5 + 0.65, 0.25, 1.0);
        gl_FragColor.rgb += uRimColor * (fresnel * topBias * uRimStrength);
        #include <dithering_fragment>`,
      );
  };
  material.needsUpdate = true;
}
