import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector2 } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/**
 * Lightweight Three.js post-processing pass: subtle warm bloom on emissives
 * (hearth, torches, spells, sunlit highlights) + ACES output pass.
 */
export function PostFx({ enabled = true }: { enabled?: boolean }) {
  const { gl, scene, camera, size } = useThree();

  const composer = useMemo(() => {
    const comp = new EffectComposer(gl);
    comp.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new Vector2(size.width, size.height),
      0.30, // cozy storybook bloom strength
      0.55, // radius
      0.82, // threshold so hearth/torches/sunlit highlights glow
    );
    comp.addPass(bloom);
    comp.addPass(new OutputPass());
    return comp;
  }, [gl, scene, camera, size.width, size.height]);

  useEffect(() => {
    composer.setSize(size.width, size.height);
    return () => {
      composer.dispose();
    };
  }, [composer, size.width, size.height]);

  useFrame(() => {
    if (!enabled) return;
    composer.render();
  }, 1);

  return null;
}
