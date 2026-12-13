// Shared tactile claymation surface helpers:
// - Procedural clay/stone micro-grain bump texture (breaks up flat "coloring book" fills)
// - Crisp dark-oak crease/edge lines (EdgesGeometry) for static architectural & prop meshes
// - Grounded radial contact-shadow discs so buildings, props & characters feel heavy and planted

import {
  CanvasTexture,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SkinnedMesh,
} from "three";

let clayBumpTex: CanvasTexture | null = null;
let contactShadowTex: CanvasTexture | null = null;
let contactShadowGeo: PlaneGeometry | null = null;
const creaseMatCache = new Map<string, LineBasicMaterial>();
const shadowMatCache = new Map<number, MeshBasicMaterial>();

export function getClayBumpTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (clayBumpTex) return clayBumpTex;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  let seed = 1337;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = 112 + ((seed >>> 24) % 34);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  clayBumpTex = new CanvasTexture(canvas);
  clayBumpTex.wrapS = RepeatWrapping;
  clayBumpTex.wrapT = RepeatWrapping;
  clayBumpTex.repeat.set(3, 3);
  clayBumpTex.needsUpdate = true;
  return clayBumpTex;
}

function getContactShadowTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (contactShadowTex) return contactShadowTex;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, "rgba(18, 13, 9, 0.92)");
  g.addColorStop(0.55, "rgba(18, 13, 9, 0.45)");
  g.addColorStop(1, "rgba(18, 13, 9, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  contactShadowTex = new CanvasTexture(canvas);
  contactShadowTex.needsUpdate = true;
  return contactShadowTex;
}

function getCreaseMaterial(opacity: number, color = "#221a14"): LineBasicMaterial {
  const key = `${color}:${Math.round(opacity * 100)}`;
  let mat = creaseMatCache.get(key);
  if (!mat) {
    mat = new LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    creaseMatCache.set(key, mat);
  }
  return mat;
}

export function applyClayMaterial(mat: MeshStandardMaterial, roughness = 0.93, maxMetalness = 0.05): void {
  mat.roughness = Math.max(mat.roughness, roughness);
  mat.metalness = Math.min(mat.metalness, maxMetalness);
  const bump = getClayBumpTexture();
  if (bump && !mat.bumpMap) {
    mat.bumpMap = bump;
    mat.bumpScale = 0.032;
    mat.needsUpdate = true;
  }
}

export function addCreaseLines(mesh: Mesh, thresholdAngle = 24, opacity = 0.48, color = "#221a14"): void {
  if (mesh instanceof SkinnedMesh) return;
  if (!mesh.geometry || mesh.userData.clayCreased) return;
  mesh.userData.clayCreased = true;
  const edges = new EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new LineSegments(edges, getCreaseMaterial(opacity, color));
  lines.name = "clay-crease-lines";
  lines.raycast = () => {};
  lines.renderOrder = 1;
  mesh.add(lines);
}

export function createContactShadowMesh(radiusX: number, radiusZ: number, opacity = 0.46): Mesh | null {
  const tex = getContactShadowTexture();
  if (!tex) return null;
  if (!contactShadowGeo) {
    contactShadowGeo = new PlaneGeometry(1, 1);
    contactShadowGeo.rotateX(-Math.PI / 2);
  }
  const key = Math.round(opacity * 100);
  let mat = shadowMatCache.get(key);
  if (!mat) {
    mat = new MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    shadowMatCache.set(key, mat);
  }
  const shadow = new Mesh(contactShadowGeo, mat);
  shadow.name = "clay-contact-shadow";
  shadow.scale.set(radiusX * 2, 1, radiusZ * 2);
  shadow.position.y = 0.03;
  shadow.raycast = () => {};
  return shadow;
}
