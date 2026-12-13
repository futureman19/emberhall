import { RowanCharacterProvider } from "./rowan-character.tsx";
import { AuthoredCharacterGeometry, AuthoredCharacterFace, AuthoredCharacterTunic } from "./authored-character.tsx";
import { applyFresnelRimHighlight, getToonGradientMap } from "./stylized-shading.ts";
// The looking-glass preview — the vale's own chibi figure, drawn live in 3D
// from the same proportions as people-meshes.tsx (FIGURE in look/figure.ts).
// The mirror answers to fingers: drag to turn them, and when left alone it
// slowly twirls on its own. Standalone by contract: people-meshes shares this
// vocabulary.
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimationClip, AnimationMixer, Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { FIGURE, HAIR } from "@/game/look/figure.ts";
import { SLOT_ANCHOR, type VoxelPartV1 } from "@/game/look/parts.ts";
import type { ResolvedLook } from "@/game/look/resolve.ts";
import type { ClassId } from "@/game/types.ts";

const LEGS = "#3a342e";
const FEET = "#2e241c";

function Mat({ color }: { color: string }) {
  return <meshToonMaterial ref={applyFresnelRimHighlight} color={color} gradientMap={getToonGradientMap()} />;
}

export function Hair({ look }: { look: ResolvedLook }) {
  const c = look.hairColor;
  if (look.hairStyle === "bald") return null;
  return (
    <group>
      <mesh position={[0, HAIR.cap.y, 0]}>
        <AuthoredCharacterGeometry part="hair_cap" size={HAIR.cap.size} />
        <Mat color={c} />
      </mesh>
      {look.hairStyle === "shag" && (
        <>
          {[-HAIR.shagSide.x, HAIR.shagSide.x].map((x) => (
            <mesh key={x} position={[x, HAIR.shagSide.y, 0]}>
              <AuthoredCharacterGeometry part="hair_shagSide" size={HAIR.shagSide.size} />
              <Mat color={c} />
            </mesh>
          ))}
          <mesh position={[0, HAIR.shagFront.y, HAIR.shagFront.z]}>
            <AuthoredCharacterGeometry part="hair_shagFront" size={HAIR.shagFront.size} />
            <Mat color={c} />
          </mesh>
        </>
      )}
      {look.hairStyle === "tail" && (
        <mesh position={[0, HAIR.tail.y, HAIR.tail.z]}>
          <AuthoredCharacterGeometry part="hair_tail" size={HAIR.tail.size} />
          <Mat color={c} />
        </mesh>
      )}
      {look.hairStyle === "long" && (
        <mesh position={[0, HAIR.long.y, HAIR.long.z]}>
          <AuthoredCharacterGeometry part="hair_long" size={HAIR.long.size} />
          <Mat color={c} />
        </mesh>
      )}
    </group>
  );
}

function PartMeshes({ parts }: { parts: VoxelPartV1[] }) {
  return (
    <>
      {parts.map((p) => {
        const { at, voxel } = SLOT_ANCHOR[p.slot];
        return p.voxels.map((v, i) => (
          <mesh key={`${p.id}-${i}`} position={[at[0] + v.x * voxel, at[1] + v.y * voxel, at[2] + v.z * voxel]}>
            <boxGeometry args={[voxel, voxel, voxel]} />
            <Mat color={v.c} />
          </mesh>
        ));
      })}
    </>
  );
}

function Figure({ look, parts = [] }: { look: ResolvedLook; parts?: VoxelPartV1[] }) {
  const g = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!g.current) return;
    g.current.position.y = Math.sin(clock.elapsedTime * 3) * 0.02;
  });
  return (
    <group ref={g}>
      <mesh position={[-FIGURE.leg.x, FIGURE.leg.y, 0]}>
        <AuthoredCharacterGeometry part="leg" side={-1} size={FIGURE.leg.size} />
        <Mat color={LEGS} />
      </mesh>
      <mesh position={[FIGURE.leg.x, FIGURE.leg.y, 0]}>
        <AuthoredCharacterGeometry part="leg" size={FIGURE.leg.size} />
        <Mat color={LEGS} />
      </mesh>
      <mesh position={[-FIGURE.foot.x, FIGURE.foot.y, FIGURE.foot.z]}>
        <AuthoredCharacterGeometry part="foot" side={-1} size={FIGURE.foot.size} />
        <Mat color={FEET} />
      </mesh>
      <mesh position={[FIGURE.foot.x, FIGURE.foot.y, FIGURE.foot.z]}>
        <AuthoredCharacterGeometry part="foot" size={FIGURE.foot.size} />
        <Mat color={FEET} />
      </mesh>
      <mesh position={[0, FIGURE.torso.y, 0]}>
        <AuthoredCharacterGeometry part="torso" size={FIGURE.torso.size} />
        <Mat color={look.garb} />
        <AuthoredCharacterTunic color={look.garb} />
      </mesh>
      {[-FIGURE.arm.x, FIGURE.arm.x].map((x) => (
        <group key={x} position={[x, FIGURE.arm.y, 0]} rotation={[0, 0, x < 0 ? 0.12 : -0.12]}>
          <mesh position={[0, FIGURE.armMesh.y, 0]}>
            <AuthoredCharacterGeometry part="arm" side={x < 0 ? -1 : 1} size={FIGURE.arm.size} />
            <Mat color={look.garb} />
          </mesh>
          <mesh position={[0, FIGURE.hand.y, 0]}>
            <AuthoredCharacterGeometry part="hand" side={x < 0 ? -1 : 1} size={FIGURE.hand.size} />
            <Mat color={look.skin} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, FIGURE.head.y, 0]}>
        <AuthoredCharacterGeometry part="head" size={FIGURE.head.size} />
        <Mat color={look.skin} />
        <AuthoredCharacterFace skin={look.skin} />
      </mesh>
      <Hair look={look} />
      <PartMeshes parts={parts} />
    </group>
  );
}

// Drag to orbit; idle for a breath and the mirror resumes its slow twirl.
function MirrorControls() {
  const [idle, setIdle] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <OrbitControls
      makeDefault
      target={[0, FIGURE.torso.y, 0]}
      enableZoom={false}
      enablePan={false}
      autoRotate={idle}
      autoRotateSpeed={-2.4}
      minPolarAngle={0.85}
      maxPolarAngle={1.65}
      onStart={() => {
        if (timer.current) clearTimeout(timer.current);
        setIdle(false);
      }}
      onEnd={() => {
        timer.current = setTimeout(() => setIdle(true), 2500);
      }}
    />
  );
}

const CLASS_TO_KAYKIT: Record<ClassId, string> = {
  ranger: "hero",
  warrior: "smith",
  mage: "healer",
  rogue: "villager",
  merchant: "barbarian",
};
const EXTRA_GEAR_RE = /(?:Sword|Shield|Crossbow|Knife|Throwable|Wand|Spellbook|Mug|Quiver|Arrow|Axe|Staff)/i;
const mirrorCache = new Map<string, { scene: Group; idle?: AnimationClip }>();

function KayKitMirrorFigure({ cls }: { cls: ClassId }) {
  const variant = CLASS_TO_KAYKIT[cls] ?? "hero";
  const [loaded, setLoaded] = useState<{ scene: Group; idle?: AnimationClip } | null>(() => mirrorCache.get(variant) ?? null);
  const mixerRef = useRef<AnimationMixer | null>(null);

  useEffect(() => {
    const hit = mirrorCache.get(variant);
    if (hit) {
      setLoaded(hit);
      return;
    }
    let active = true;
    void new GLTFLoader().loadAsync(`/art/kaykit/${variant}.glb`).then(({ scene, animations }) => {
      scene.traverse((obj) => {
        if (EXTRA_GEAR_RE.test(obj.name)) {
          obj.visible = false;
          return;
        }
        if (obj instanceof Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
          if (obj.material instanceof MeshStandardMaterial) {
            obj.material.roughness = Math.max(obj.material.roughness, 0.82);
          }
        }
      });
      const idle = animations.find((a) => a.name === "Idle") ?? animations[0];
      const entry = { scene, idle };
      mirrorCache.set(variant, entry);
      if (active) setLoaded(entry);
    });
    return () => {
      active = false;
    };
  }, [variant]);

  const instance = useMemo(() => (loaded ? (SkeletonUtils.clone(loaded.scene) as Group) : null), [loaded]);

  useEffect(() => {
    if (!instance || !loaded?.idle) {
      mixerRef.current = null;
      return;
    }
    const mixer = new AnimationMixer(instance);
    mixer.clipAction(loaded.idle).play();
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
    };
  }, [instance, loaded]);

  useFrame((_, delta) => {
    mixerRef.current?.update(Math.min(delta, 0.05));
  });

  if (!instance) return null;
  return <primitive object={instance} scale={0.72} rotation={[0, Math.PI, 0]} />;
}

export function LookPreview({
  look,
  parts = [],
  cls = "ranger",
}: {
  look: ResolvedLook;
  parts?: VoxelPartV1[];
  cls?: ClassId;
}) {
  // Canvas is client-only; wait for mount so SSR skips it cleanly.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return (
    <Canvas camera={{ position: [1.5, 1.25, -2.85], fov: 38 }} onCreated={({ camera }) => camera.lookAt(0, 0.82, 0)}>
      <hemisphereLight args={["#f5e8cc", "#3e362e", 1.35]} />
      <directionalLight position={[3, 5, -4]} intensity={1.25} color="#f7e7c8" />
      <directionalLight position={[-3, 2, 3]} intensity={0.45} color="#d9b27a" />
      <KayKitMirrorFigure cls={cls} />
      <group visible={false}>
        <RowanCharacterProvider skin={look.skin} hair={look.hairColor}>
          <Figure look={look} parts={parts} />
        </RowanCharacterProvider>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <circleGeometry args={[0.92, 32]} />
        <meshStandardMaterial color="#2a241e" roughness={0.9} />
      </mesh>
      <MirrorControls />
    </Canvas>
  );
}
