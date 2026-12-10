import { DataTexture, NearestFilter, RGBAFormat, UnsignedByteType } from "three";

let cachedGradientMap: DataTexture | null = null;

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
