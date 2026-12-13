import * as THREE from "three";

function fade(t: number) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function hash2(ix: number, iy: number, seed: number, period: number) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x + seed, 374761393) ^ Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, period: number, seed: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const ux = fade(x - x0);
  const uy = fade(y - y0);
  const a = hash2(x0, y0, seed, period);
  const b = hash2(x0 + 1, y0, seed, period);
  const c = hash2(x0, y0 + 1, seed, period);
  const d = hash2(x0 + 1, y0 + 1, seed, period);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, cells: number, seed: number) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  let s = 0;
  for (let i = 0; i < 5; i++) {
    v += a * vnoise(x * f, y * f, cells * f, seed + i * 19);
    s += a;
    a *= 0.5;
    f *= 2;
  }
  return v / s;
}

function makeTex(size: number, paint: (u: number, v: number) => [number, number, number]) {
  const data = new Uint8Array(size * size * 4);
  const cells = 8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = paint((x / size) * cells, (y / size) * cells);
      const i = (y * size + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function makeGrassTex() {
  return makeTex(512, (u, v) => {
    const w = fbm(u + 2.2, v + 1.4, 8, 3);
    const clump = fbm(u + w * 1.8, v - w * 1.6, 8, 1);
    const band = Math.floor(clump * 5) / 5;
    const stroke = fbm(u * 1.5 + w * 0.6, v * 5.2, 16, 17);
    const patch = fbm(u * 0.5 + 4, v * 0.5, 4, 11);
    const tuft = fbm(u * 7.5, v * 7.5, 32, 41);
    const tone = band * 0.55 + clump * 0.25 + stroke * 0.2;
    let r = 0.16 + tone * 0.24;
    let g = 0.40 + tone * 0.30 - patch * 0.04;
    let b = 0.14 + tone * 0.14;
    if (patch > 0.62) {
      const d = (patch - 0.62) / 0.38;
      r = r * (1 - d) + (0.44 + stroke * 0.10) * d;
      g = g * (1 - d) + (0.54 + tone * 0.12) * d;
      b = b * (1 - d) + (0.18 + stroke * 0.04) * d;
    }
    // Stylized grass-blade tuft shadows & sunlit tips (rich sculpted clay relief)
    if (tuft > 0.68) {
      r += 0.14;
      g += 0.17;
      b += 0.05;
    } else if (tuft < 0.34) {
      r *= 0.54;
      g *= 0.58;
      b *= 0.56;
    }
    return [Math.min(255, r * 255), Math.min(255, g * 255), Math.min(255, b * 255)];
  });
}

export function makeGrassBumpTex() {
  return makeTex(256, (u, v) => {
    const mound = fbm(u * 2.8, v * 2.8, 12, 19);
    const tuft = fbm(u * 7.5, v * 7.5, 28, 31);
    const grain = fbm(u * 16.0, v * 16.0, 56, 53);
    const raw = mound * 0.42 + tuft * 0.38 + grain * 0.20;
    const h = 0.5 + (raw - 0.5) * 1.95;
    const val = Math.min(255, Math.max(0, Math.round(h * 255)));
    return [val, val, val];
  });
}

export function makeDirtTex() {
  return makeTex(512, (u, v) => {
    const n = fbm(u, v, 8, 31);
    const band = Math.floor(n * 4) / 4;
    const grit = fbm(u * 4.5, v * 4.5, 32, 41);
    const tone = band * 0.55 + n * 0.45;
    let r = 0.42 + tone * 0.24 + grit * 0.06;
    let g = 0.30 + tone * 0.18 + grit * 0.04;
    let b = 0.18 + tone * 0.10;
    // Stylized pebble highlights & deep soil crevices
    if (grit > 0.72) {
      r += 0.15;
      g += 0.12;
      b += 0.09;
    } else if (grit < 0.30) {
      r *= 0.68;
      g *= 0.66;
      b *= 0.64;
    }
    return [Math.min(255, r * 255), Math.min(255, g * 255), Math.min(255, b * 255)];
  });
}

export const GROUND_SHADER = `
varying vec3 vWp;
varying vec3 vCover;
uniform sampler2D uDirt;
uniform vec2 uOrigin;
uniform float uNear;
uniform float uFar;
uniform vec3 uFog;
uniform float uLod;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
float fbm(vec2 p){
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
`;
