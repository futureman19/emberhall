import * as THREE from "three";

/** Decorative GLBs must never consume world-pointer raycasts. */
export const noArtRaycast = () => {};

/** Object3D.clone does not preserve own raycast overrides; reinstall them. */
export function cloneDecorativeGroup(template: THREE.Group): THREE.Group {
  const object = template.clone(true);
  object.traverse((part) => {
    part.raycast = noArtRaycast;
  });
  return object;
}
