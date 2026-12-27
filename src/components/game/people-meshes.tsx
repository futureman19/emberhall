import { RowanCharacterProvider } from "./rowan-character.tsx";
import { TinyGladeHero } from "./tiny-glade-hero.tsx";
import { CustomFigure } from "./player-figure.tsx";
import { useCustomFigureReady } from "./player-figure-ready.ts";
import type { CustomFigureId } from "./player-figure-art.ts";
import { applyFresnelRimHighlight, getContactShadowTexture } from "./stylized-shading.ts";
import { equipmentMaterial, type EquipmentSurface } from "./equipment-material.ts";
import { AuthoredCharacterGeometry, AuthoredCharacterFace, AuthoredCharacterTunic } from "./authored-character.tsx";
import { Html } from "@react-three/drei";
import { AuthoredOffhandGeometry } from "./authored-offhand.tsx";
import { AuthoredWeaponGeometry } from "./authored-weapon.tsx";
import { ForgedWeapon } from "./forged-weapon";
import type { RareItem } from "@/game/types";
import { AuthoredToolGeometry } from "./authored-tool.tsx";
import { WEAR_HEX } from "./wear-hex.ts";
import { playerVisualYaw } from "./character-facing";
import { civicCharacterArt, civicVisualYaw } from "./civic-character.ts";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Quaternion, type Group, type Mesh, type MeshBasicMaterial, type PointLight } from "three";
import { CLASS_META, SECONDS_PER_HOUR } from "@/game/catalog";
import { bobPhase } from "@/game/living-motion";
import { HEALING_DURATION, healingPose } from "@/game/healing-animation";
import { TAMING_DURATION, tamingPose } from "@/game/taming-animation";
import { CRAFTING_DURATION, craftingPose } from "@/game/crafting-animation";
import { getCraftFx } from "@/game/craft";
import { CORPSE_DURATION, corpseFxAge, corpsePose, getCorpseFx } from "@/game/corpse-animation";
import { CONSTRUCTION_DURATION, constructionLabel, constructionPose, getConstructionFx } from "@/game/construction-animation";
import { COMPANION_DURATION, companionPose, getCompanionFx } from "@/game/companion-animation";
import { NPC_INTERACTION_DURATION, NPC_INTERACTION_LABEL, getNpcInteractionFx, npcInteractionPose } from "@/game/npc-interaction-animation";
import { PERSONAL_ACTION_DURATION, getPersonalActionFx, personalActionPose } from "@/game/personal-action-animation";
import { EXTRACTION_DURATION, extractionPose, extractionVisualProfile, getExtractionFx } from "@/game/extraction-animation";
import { GATHERING_DURATION, gatheringPose, gatheringVisualProfile, getGatheringFx } from "@/game/gathering-animation";
import { groundY } from "@/game/height";
import { keepStoryY, insideKeep, onKeepStairs } from "@/game/keep-story";
import { keepPlayerOffset } from "./keep-presentation.ts";
import { getWorld } from "@/game/live";
import { useGraphicsSettings } from "@/game/graphics-settings";
import { FIGURE, HAIR } from "@/game/look/figure.ts";
import { SLOT_ANCHOR, partsById } from "@/game/look/parts.ts";
import { resolveLook } from "@/game/look/resolve.ts";
import type { ResolvedLook } from "@/game/look/resolve.ts";
import { getHealingFx, getCombatFx, workPitch } from "@/game/player";
import { weaponForm, weaponPose, WEAPON_PROFILES, type WeaponForm } from "@/game/weapon-animation";
import { effectiveMain } from "@/game/rare";
import { attackPhase, bowDrawAmount, meleeSwingPitch } from "@/game/combat-animation";
import { windupGlow } from "@/game/magery-animation";
import { useGame } from "@/game/store";
import { TowerShield } from "./tower-shield";
import type { ItemId, Person, WearSlot } from "@/game/types";

function groundAt(x: number, z: number, story = 0) {
  return groundY(getWorld(), x, z) + keepStoryY(story);
}

// Wardrobe colors live in wear-hex.ts — shared with the You drawer's doll.

// Hair vocabulary — crop alone is the vale's classic cap (bit-for-bit parity
// when no look is stored); the rest are the looking glass's offerings.
function HairMeshes({ look, ghost, authored = false }: { look: ResolvedLook; ghost: boolean; authored?: boolean }) {
  const c = look.hairColor;
  if (look.hairStyle === "bald") return null;
  return (
    <group>
      <mesh position={[0, HAIR.cap.y, 0]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="hair_cap" size={HAIR.cap.size} authored={authored} />
        <Mat color={c} ghost={ghost} />
      </mesh>
      {look.hairStyle === "shag" && (
        <>
          {[-HAIR.shagSide.x, HAIR.shagSide.x].map((x) => (
            <mesh key={x} position={[x, HAIR.shagSide.y, 0]} castShadow={!ghost}>
              <AuthoredCharacterGeometry part="hair_shagSide" size={HAIR.shagSide.size} authored={authored} />
              <Mat color={c} ghost={ghost} />
            </mesh>
          ))}
          <mesh position={[0, HAIR.shagFront.y, HAIR.shagFront.z]} castShadow={!ghost}>
            <AuthoredCharacterGeometry part="hair_shagFront" size={HAIR.shagFront.size} authored={authored} />
            <Mat color={c} ghost={ghost} />
          </mesh>
        </>
      )}
      {look.hairStyle === "tail" && (
        <mesh position={[0, HAIR.tail.y, HAIR.tail.z]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="hair_tail" size={HAIR.tail.size} authored={authored} />
          <Mat color={c} ghost={ghost} />
        </mesh>
      )}
      {look.hairStyle === "long" && (
        <mesh position={[0, HAIR.long.y, HAIR.long.z]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="hair_long" size={HAIR.long.size} authored={authored} />
          <Mat color={c} ghost={ghost} />
        </mesh>
      )}
    </group>
  );
}

function EquipmentMat({ ghost, ...surface }: EquipmentSurface & { ghost: boolean }) {
  return <meshStandardMaterial {...equipmentMaterial(ghost, surface)} />;
}

function Mat({ color, ghost }: { color: string; ghost: boolean }) {
  if (ghost) {
    return (
      <meshStandardMaterial
        color="#ece6d8"
        emissive="#c9c3b6"
        emissiveIntensity={0.55}
        transparent
        opacity={0.58}
        roughness={0.4}
        depthWrite={false}
      />
    );
  }
  // R3F reuses this material across ghost/invisibility transitions. Restore
  // every switched property explicitly; removed scalar props can reset to 0.
  return <meshStandardMaterial ref={applyFresnelRimHighlight} color={color} roughness={0.82} opacity={1} transparent={false} depthWrite={true} emissive="#000000" emissiveIntensity={1} />;
}

function Hatchet({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.15, 0, 0.35]}>
      <mesh position={[0, 0.16, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="hatchet_handle"><boxGeometry args={[0.045, 0.42, 0.045]} /></AuthoredToolGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0.08, 0.36, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="hatchet_head"><boxGeometry args={[0.2, 0.1, 0.07]} /></AuthoredToolGeometry>
        <EquipmentMat ghost={ghost} color="#8a8680" metalness={0.45} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Knife({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.42, 0.04]} rotation={[0.2, 0, 0.2]}>
      <mesh position={[0, 0.08, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="knife_handle"><boxGeometry args={[0.04, 0.16, 0.04]} /></AuthoredWeaponGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0, 0.24, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="knife_blade"><boxGeometry args={[0.05, 0.22, 0.02]} /></AuthoredWeaponGeometry>
        <EquipmentMat ghost={ghost} color="#9a9286" metalness={0.55} roughness={0.32} />
      </mesh>
    </group>
  );
}

function Sword({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.12, 0, 0.28]}>
      <mesh position={[0, 0.1, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="sword_handle"><boxGeometry args={[0.045, 0.22, 0.045]} /></AuthoredWeaponGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0, 0.22, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="sword_guard"><boxGeometry args={[0.16, 0.04, 0.04]} /></AuthoredWeaponGeometry>
        <EquipmentMat ghost={ghost} color="#8a8680" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.44, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="sword_blade"><boxGeometry args={[0.055, 0.46, 0.02]} /></AuthoredWeaponGeometry>
        <EquipmentMat ghost={ghost} color="#c9c3b6" metalness={0.65} roughness={0.28} />
      </mesh>
    </group>
  );
}

function Club({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.15, 0, 0.3]}>
      <mesh position={[0, 0.22, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="club_handle"><boxGeometry args={[0.055, 0.5, 0.055]} /></AuthoredWeaponGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0, 0.48, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="club_head"><boxGeometry args={[0.12, 0.16, 0.12]} /></AuthoredWeaponGeometry>
        <Mat color="#6a4a32" ghost={ghost} />
      </mesh>
    </group>
  );
}

function Mace({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.15, 0, 0.3]}>
      <mesh position={[0, 0.2, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="mace_handle"><boxGeometry args={[0.045, 0.42, 0.045]} /></AuthoredWeaponGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0, 0.46, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="mace_head"><boxGeometry args={[0.16, 0.16, 0.16]} /></AuthoredWeaponGeometry>
        <EquipmentMat ghost={ghost} color="#8a8680" metalness={0.5} roughness={0.38} />
      </mesh>
    </group>
  );
}

function Staff({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.5, 0.04]} rotation={[0.08, 0, 0.22]}>
      <mesh position={[0, 0.38, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="staff_handle"><boxGeometry args={[0.04, 0.9, 0.04]} /></AuthoredWeaponGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0, 0.86, 0]} castShadow={!ghost}>
        <AuthoredWeaponGeometry part="staff_head"><boxGeometry args={[0.1, 0.1, 0.1]} /></AuthoredWeaponGeometry>
        <EquipmentMat ghost={ghost} color="#c9a36a" roughness={0.45} />
      </mesh>
    </group>
  );
}

function Bow({ ghost }: { ghost: boolean }) {
  const arrow = useRef<Group>(null);
  useFrame(() => {
    const a = arrow.current;
    if (!a) return;
    const world = getWorld();
    const draw = bowDrawAmount(world.player.workT);
    a.visible = !ghost && world.player.intent.kind === "hunt" && draw > 0.04;
    a.position.z = -0.05 - draw * 0.26;
  });
  return (
    <group position={[0.04, -0.4, 0.02]} rotation={[0.1, 0.4, 0.15]}>
      <mesh position={[0, 0.28, 0]} castShadow={!ghost}>
        <AuthoredOffhandGeometry part="bow_limb"><boxGeometry args={[0.04, 0.62, 0.04]} /></AuthoredOffhandGeometry>
        <Mat color="#6a4a32" ghost={ghost} />
      </mesh>
      <mesh position={[0.08, 0.28, 0]} castShadow={!ghost}>
        <AuthoredOffhandGeometry part="bow_string"><boxGeometry args={[0.02, 0.56, 0.02]} /></AuthoredOffhandGeometry>
        <EquipmentMat ghost={ghost} color="#ece6d8" roughness={0.6} />
      </mesh>
      <group ref={arrow} position={[0, 0.28, -0.05]} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.78, 5]} />
          <meshBasicMaterial color="#d8efff" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.035, 0.1, 5]} />
          <meshStandardMaterial color="#9a9286" metalness={0.35} roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
}

function Torch({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.18, 0, 0.25]}>
      <mesh position={[0, 0.18, 0]} castShadow={!ghost}>
        <AuthoredOffhandGeometry part="torch_handle"><boxGeometry args={[0.045, 0.36, 0.045]} /></AuthoredOffhandGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <AuthoredOffhandGeometry part="torch_ember"><boxGeometry args={[0.08, 0.1, 0.08]} /></AuthoredOffhandGeometry>
        <EquipmentMat ghost={ghost}
          color="#a85a42"
          emissive="#a85a42"
          emissiveIntensity={0.8}
          ghostIntensity={0.2}
        />
      </mesh>
      {!ghost && <pointLight color="#e0b56a" intensity={1.6} distance={5.2} />}
    </group>
  );
}

export function Shield({ id, ghost }: { id: ItemId; ghost: boolean }) {
  if (id === "tower_shield") return <TowerShield ghost={ghost} />;
  const iron = id === "heater";
  return (
    <group position={[-0.02, -0.28, 0.08]} rotation={[0.2, 0.15, -0.35]}>
      <mesh castShadow={!ghost}>
        <AuthoredOffhandGeometry part={iron ? "heater_face" : "shield_face"}><boxGeometry args={[0.28, 0.38, 0.06]} /></AuthoredOffhandGeometry>
        <EquipmentMat ghost={ghost}
          color={iron ? "#8a8680" : "#6a4a32"}
          metalness={iron ? 0.5 : 0.05}
          roughness={iron ? 0.4 : 0.85}
        />
      </mesh>
      <mesh position={[0, 0.02, 0.04]}>
        <AuthoredOffhandGeometry part={iron ? "heater_boss" : "shield_boss"}><boxGeometry args={[0.1, 0.1, 0.04]} /></AuthoredOffhandGeometry>
        <EquipmentMat ghost={ghost} color="#c9a36a" roughness={0.5} />
      </mesh>
    </group>
  );
}

export function Held({ id, ghost }: { id: ItemId; ghost: boolean }) {
  const item = useGame(s => s.snap.player.rares.find(r => r.uid === s.snap.player.wearRare.main && r.base === id));
  if (id === "dagger" || id === "spear" || id === "war_axe") return <WeaponGrip form={id} ghost={ghost} item={item} />;
  if (id === "war_hammer" || id === "quarterstaff" || (id === "mace" && item?.formId === "mace")) return <ForgedWeapon id={id} ghost={ghost} item={item} />;
  if (id === "hatchet") return <Hatchet ghost={ghost} />;
  if (id === "pick") return <Pick ghost={ghost} />;
  if (id === "hoe") return <Hoe ghost={ghost} />;
  if (id === "knife") return <Knife ghost={ghost} />;
  if (id === "sword") return <Sword ghost={ghost} />;
  if (id === "club") return <Club ghost={ghost} />;
  if (id === "mace") return <Mace ghost={ghost} />;
  if (id === "staff") return <Staff ghost={ghost} />;
  if (id === "bow") return <Bow ghost={ghost} />;
  if (id === "torch") return <Torch ghost={ghost} />;
  if (id === "fishing_rod") return <FishingRod ghost={ghost} />;
  return null;
}

function FishingRod({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.01, -0.28, 0.04]} rotation={[0.18, 0, 0.28]}>
      <mesh position={[0, 0.42, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="fishing_rod_handle"><cylinderGeometry args={[0.018, 0.032, 0.9, 6]} /></AuthoredToolGeometry>
        <Mat color="#6a4a32" ghost={ghost} />
      </mesh>
      <mesh position={[0, -0.03, 0.035]} rotation={[Math.PI / 2, 0, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="fishing_rod_head"><torusGeometry args={[0.07, 0.014, 6, 12]} /></AuthoredToolGeometry>
        <EquipmentMat ghost={ghost} color="#8a8680" metalness={0.45} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Hoe({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.15, 0, 0.35]}>
      <mesh position={[0, 0.16, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="hoe_handle"><boxGeometry args={[0.04, 0.44, 0.04]} /></AuthoredToolGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0.1, 0.38, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="hoe_head"><boxGeometry args={[0.22, 0.05, 0.12]} /></AuthoredToolGeometry>
        <EquipmentMat ghost={ghost} color="#8a8680" metalness={0.45} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Pick({ ghost }: { ghost: boolean }) {
  return (
    <group position={[0.02, -0.44, 0.04]} rotation={[0.15, 0, 0.35]}>
      <mesh position={[0, 0.16, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="pick_handle"><boxGeometry args={[0.04, 0.44, 0.04]} /></AuthoredToolGeometry>
        <Mat color="#5a3e28" ghost={ghost} />
      </mesh>
      <mesh position={[0.02, 0.38, 0]} castShadow={!ghost}>
        <AuthoredToolGeometry part="pick_head"><boxGeometry args={[0.28, 0.07, 0.06]} /></AuthoredToolGeometry>
        <EquipmentMat ghost={ghost} color="#9a9286" metalness={0.5} roughness={0.38} />
      </mesh>
    </group>
  );
}

// Pivot the +Y-authored blade at the hand: the figure faces -Z.
function WeaponGrip({ form, ghost, item }: { form: WeaponForm; ghost: boolean; item?: RareItem | null }) {
  const grip = useRef<Group>(null);
  useFrame(() => {
    const g = grip.current;
    if (!g) return;
    let arm = g.parent;
    while (arm && arm.name !== "weapon-arm") arm = arm.parent;
    const pitch = arm?.rotation.x ?? 0;
    g.rotation.x = form === "war_axe" ? -pitch - Math.max(0, Math.min(1, (2.8 - pitch) / 1.35)) * 1.5 - 0.12 : -2 * pitch - 0.12;
  });
  return <group ref={grip} position={[0, -0.38, 0.04]}><group position={[0, 0.38, -0.04]}><ForgedWeapon id={form} ghost={ghost} item={item} /></group></group>;
}

// The actual stowed form stays in the hand only during its outgoing motion.
// Bounded fixed groups avoid a React state update in every render frame.
function StowingWeapon({ form }: { form: WeaponForm }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (!group.current) return;
    const world = getWorld();
    const fx = getPersonalActionFx(world);
    const age = fx ? (world.hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const self = world.people.find(p => p.isPlayer);
    group.current.visible = Boolean(self && !self.ghost && !self.path.length && world.player.intent.kind === "none" && fx?.kind === "equipment" && fx.slot === "main" && fx.direction === "unequip" && fx.item === form && age >= 0 && age < WEAPON_PROFILES[form].draw && !effectiveMain(world));
  });
  return <group name={`weapon-stow-${form}`} ref={group} visible={false}><Held id={form} ghost={false} /></group>;
}

function MeleeSwingArc() {
  const arc = useRef<Mesh>(null);
  useFrame(() => {
    const mesh = arc.current;
    if (!mesh) return;
    const world = getWorld();
    const phase = attackPhase(world.player.workT);
    const form = weaponForm(effectiveMain(world));
    const self = world.people.find(person => person.isPlayer);
    if (form) {
      const start = WEAPON_PROFILES[form].windup;
      mesh.visible = Boolean(self && !self.ghost && !self.path.length && world.player.intent.kind === "hunt" && phase > start);
      if (!mesh.visible) return;
      const strike = (phase - start) / (1 - start);
      mesh.position.set(0.28, 0.95, -0.6 - strike * (form === "spear" ? 0.7 : 0.3));
      mesh.rotation.set(form === "war_axe" ? 0 : -Math.PI / 2, form === "war_axe" ? Math.PI / 2 : 0, form === "war_axe" ? strike * 1.8 : 0);
      mesh.scale.set(form === "war_axe" ? 0.85 : 0.16, form === "spear" ? 1.2 : 0.65, 1);
      (mesh.material as MeshBasicMaterial).opacity = Math.sin(strike * Math.PI) * 0.8;
      return;
    }
    mesh.position.set(0, 0.14, 0.14);
    mesh.rotation.set(-Math.PI / 2, 0, 0);
    const live =
      world.player.intent.kind === "hunt" &&
      world.player.wear.main !== "bow" &&
      phase > 0.36 &&
      phase < 0.82;
    mesh.visible = live;
    if (!live) return;
    const strike = Math.sin(((phase - 0.36) / 0.46) * Math.PI);
    mesh.rotation.z = -0.95 + phase * 1.9;
    mesh.scale.setScalar(1 + strike * 0.5);
    const material = mesh.material as MeshBasicMaterial;
    material.opacity = 0.55 + strike * 0.4;
  });
  return (
    <mesh
      ref={arc}
      visible={false}
      renderOrder={6}
      position={[0, 0.14, 0.14]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <ringGeometry args={[0.48, 0.76, 24, 1, -1.05, 2.1]} />
      <meshBasicMaterial
        color="#ffd36a"
        transparent
        opacity={0.9}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function PalmFlame() {
  const wrap = useRef<Group>(null);
  const flame = useRef<Group>(null);
  const core = useRef<Mesh>(null);
  const cone = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const light = useRef<PointLight>(null);
  const q = useMemo(() => new Quaternion(), []);
  useFrame(() => {
    const w = wrap.current;
    const f = flame.current;
    if (!w || !f) return;
    const world = getWorld();
    const you = world.people.find((x) => x.isPlayer);
    const live = Boolean(
      you && !you.ghost && !you.path.length && world.player.intent.kind === "cast",
    );
    w.visible = live;
    if (!live) return;
    w.parent?.getWorldQuaternion(q);
    f.quaternion.copy(q).invert();
    const t = world.player.workT * 14;
    const s =
      0.72 +
      Math.min(1, world.player.workT / 0.28) * 0.45 +
      Math.sin(t) * 0.12 +
      Math.sin(t * 2.4) * 0.08;
    f.scale.setScalar(s);
    f.rotation.y += world.player.workT * 5;
    // The flame wears the spell's color while the words are spoken.
    const glow = windupGlow(world.player.intent.spell);
    if (core.current) (core.current.material as MeshBasicMaterial).color.set(glow);
    if (cone.current) {
      const mat = cone.current.material as MeshBasicMaterial;
      mat.color.set(glow).multiplyScalar(0.55);
    }
    if (halo.current) {
      const mat = halo.current.material as MeshBasicMaterial;
      mat.color.set(glow).offsetHSL(0, -0.1, 0.08);
    }
    if (light.current) light.current.color.set(glow);
  });
  return (
    <group ref={wrap} position={[0, -0.44, 0.02]} visible={false}>
      <group ref={flame}>
        <mesh ref={core} position={[0, 0.05, 0]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshBasicMaterial
            color="#e8f2ff"
            transparent
            opacity={0.95}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={cone} position={[0, 0.16, 0]}>
          <coneGeometry args={[0.06, 0.22, 6]} />
          <meshBasicMaterial
            color="#4a7ec8"
            transparent
            opacity={0.78}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={halo} position={[0, 0.1, 0]}>
          <sphereGeometry args={[0.15, 8, 6]} />
          <meshBasicMaterial
            color="#7aa8e8"
            transparent
            opacity={0.3}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <pointLight ref={light} color="#8eb8ff" intensity={1.7} distance={2.6} />
      </group>
    </group>
  );
}

function BandageWrap() {
  const group = useRef<Group>(null);
  useFrame(() => {
    const wrap = group.current;
    if (!wrap) return;
    const fx = getHealingFx();
    const age = fx ? (getWorld().hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const pose = healingPose(age);
    wrap.visible = pose.wrap > 0;
    if (!wrap.visible) return;
    wrap.rotation.y = age * 5.5;
    wrap.scale.setScalar(0.82 + pose.wrap * 0.22);
  });
  return (
    <group ref={group} visible={false} renderOrder={7}>
      <mesh position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.34, 0.065, 8, 24]} />
        <meshBasicMaterial
          color="#fff8e7"
          transparent
          opacity={0.92}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0.22, 0]}>
        <torusGeometry args={[0.32, 0.06, 8, 24]} />
        <meshBasicMaterial
          color="#ece6d8"
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0.28, 0.48, 0.04]} rotation={[0.2, 0, -0.35]}>
        <boxGeometry args={[0.12, 0.58, 0.055]} />
        <meshBasicMaterial
          color="#fff8e7"
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.82, -0.16]} rotation={[0, 0, 0.72]}>
        <boxGeometry args={[0.52, 0.09, 0.045]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.92}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.82, -0.15]} rotation={[0, 0, -0.72]}>
        <boxGeometry args={[0.52, 0.09, 0.045]} />
        <meshBasicMaterial
          color="#ece6d8"
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={8} position={[0, 0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.46, 0.59, 28, 1, 0.2, 4.8]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.88}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={8} position={[0, 0.86, 0]} rotation={[-Math.PI / 2, 0, Math.PI]}>
        <ringGeometry args={[0.4, 0.52, 24, 1, 0.35, 4.4]} />
        <meshBasicMaterial
          color="#fff8e7"
          transparent
          opacity={0.82}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <group position={[0.72, 1.48, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh renderOrder={9}>
          <cylinderGeometry args={[0.32, 0.32, 0.68, 16]} />
          <meshBasicMaterial
            color="#ffffff"
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
        <mesh renderOrder={10} position={[0, 0.345, 0]}>
          <cylinderGeometry args={[0.13, 0.13, 0.02, 14]} />
          <meshBasicMaterial
            color="#8a8d90"
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
      </group>
      <mesh renderOrder={9} position={[0.24, 1.26, 0]} rotation={[0, 0, -0.3]}>
        <boxGeometry args={[1.05, 0.17, 0.07]} />
        <meshBasicMaterial
          color="#fff8e7"
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function BandageBillboard() {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const fx = getHealingFx();
    const age = fx ? (getWorld().hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const pose = healingPose(age);
    const visible = age >= 0 && age < HEALING_DURATION && pose.wrap > 0;
    element.style.display = visible ? "grid" : "none";
    if (!visible) return;
    element.style.opacity = String(Math.min(1, pose.wrap * 1.35));
    element.style.transform = `scale(${0.9 + pose.wrap * 0.12})`;
  });
  return (
    <Html position={[0, 3.2, 0]} center zIndexRange={[40, 0]} style={{ pointerEvents: "none" }}>
      <div
        ref={label}
        style={{
          display: "none",
          placeItems: "center",
          gap: 3,
          minWidth: 72,
          padding: "5px 8px",
          border: "1px solid rgba(255, 211, 106, 0.75)",
          borderRadius: 8,
          background: "rgba(20, 18, 15, 0.86)",
          boxShadow: "0 4px 16px rgba(0, 0, 0, 0.45)",
          color: "#fff8e7",
          fontFamily: "serif",
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          transformOrigin: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", height: 16 }}>
          <div
            style={{
              width: 22,
              height: 14,
              borderRadius: 7,
              background: "#fff",
              border: "2px solid #d8d4cc",
              boxShadow: "inset 0 0 0 4px #8a8d90",
            }}
          />
          <div
            style={{
              width: 26,
              height: 7,
              marginLeft: -2,
              borderRadius: "0 4px 4px 0",
              background: "#fff8e7",
              transform: "rotate(-8deg)",
              transformOrigin: "left center",
            }}
          />
        </div>
        <span>Bandaging</span>
      </div>
    </Html>
  );
}

function CraftingTool() {
  const hammer = useRef<Group>(null);
  const saw = useRef<Group>(null);
  const spoon = useRef<Group>(null);
  useFrame(() => {
    const fx = getCraftFx();
    const age = fx ? (getWorld().hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const live = Boolean(fx && age >= 0 && age < CRAFTING_DURATION);
    const pose = fx ? craftingPose(fx.kind, age) : { work: 0, strike: 0, stir: 0 };
    if (hammer.current) { hammer.current.visible = live && fx?.kind === "smithing"; hammer.current.rotation.z = -0.25 - pose.strike * 0.75; }
    if (saw.current) { saw.current.visible = live && fx?.kind === "carpentry"; saw.current.position.z = -0.18 + Math.sin(age * 26) * 0.18 * pose.work; }
    if (spoon.current) { spoon.current.visible = live && fx?.kind === "cooking"; spoon.current.rotation.y = age * 8; spoon.current.rotation.z = 0.32 + pose.stir * 0.24; }
  });
  return (
    <group>
      <group ref={hammer} visible={false} position={[0.02, -0.48, 0.04]}><mesh position={[0, 0.2, 0]}><boxGeometry args={[0.05, 0.5, 0.05]} /><meshStandardMaterial color="#5a3e28" roughness={0.9} /></mesh><mesh position={[0, 0.48, 0]}><boxGeometry args={[0.28, 0.14, 0.14]} /><meshStandardMaterial color="#9a9286" metalness={0.65} roughness={0.3} /></mesh></group>
      <group ref={saw} visible={false} position={[0, -0.34, 0]} rotation={[0.25, 0, 0.4]}><mesh><boxGeometry args={[0.08, 0.46, 0.04]} /><meshStandardMaterial color="#5a3e28" roughness={0.9} /></mesh><mesh position={[0, -0.28, 0]}><boxGeometry args={[0.42, 0.18, 0.025]} /><meshStandardMaterial color="#c9c3b6" metalness={0.55} roughness={0.3} /></mesh></group>
      <group ref={spoon} visible={false} position={[0, -0.42, 0]}><mesh><cylinderGeometry args={[0.025, 0.025, 0.58, 6]} /><meshStandardMaterial color="#8a6a42" roughness={0.85} /></mesh><mesh position={[0, -0.32, 0]}><sphereGeometry args={[0.09, 8, 6]} /><meshStandardMaterial color="#8a6a42" roughness={0.85} /></mesh></group>
    </group>
  );
}

function CraftingBillboard() {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const fx = getCraftFx();
    const age = fx ? (getWorld().hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const visible = Boolean(fx && age >= 0 && age < CRAFTING_DURATION);
    element.style.display = visible ? "grid" : "none";
    if (!fx || !visible) return;
    const labelText = fx.kind === "smithing" ? "Smithing" : fx.kind === "carpentry" ? "Carpentry" : "Cooking";
    const icon = fx.kind === "smithing" ? "⚒" : fx.kind === "carpentry" ? "SAW" : "♨";
    element.innerHTML = `<span style="font-size:18px;line-height:1">${icon}</span><span>${labelText}</span>`;
    element.style.borderColor = fx.success ? "rgba(255, 211, 106, 0.88)" : "rgba(168, 90, 66, 0.9)";
    element.style.color = fx.success ? "#fff8e7" : "#ece6d8";
  });
  return (
    <Html position={[0, 3.2, 0]} center zIndexRange={[36, 0]} style={{ pointerEvents: "none" }}>
      <div ref={label} style={{ display: "none", placeItems: "center", gap: 2, minWidth: 82, padding: "6px 9px", border: "1px solid rgba(255, 211, 106, 0.8)", borderRadius: 8, background: "rgba(20, 18, 15, 0.9)", boxShadow: "0 0 16px rgba(0, 0, 0, 0.5)", fontFamily: "serif", fontSize: 9, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }} />
    </Html>
  );
}

function GatheringTool() {
  const seed = useRef<Group>(null);
  const crop = useRef<Group>(null);
  const sapling = useRef<Group>(null);
  useFrame(() => {
    const fx = getGatheringFx();
    const age = fx ? (getWorld().hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const live = Boolean(fx && age >= 0 && age < GATHERING_DURATION);
    const pose = fx ? gatheringPose(fx.kind, age) : { scatter: 0, pull: 0, settle: 0 };
    if (seed.current) { seed.current.visible = live && fx?.kind === "sowing"; seed.current.rotation.z = -0.45 + pose.scatter * 0.5; }
    if (crop.current) { crop.current.visible = live && fx?.kind === "harvesting"; crop.current.position.y = -0.45 + pose.pull * 0.24; }
    if (sapling.current) { sapling.current.visible = live && fx?.kind === "forestry"; sapling.current.rotation.z = 0.25 - pose.settle * 0.35; }
  });
  return (
    <group>
      <group ref={seed} visible={false} position={[0, -0.42, -0.08]}>
        {[-0.08, 0, 0.08].map((x) => <mesh key={x} position={[x, 0, Math.abs(x) * 0.5]}><sphereGeometry args={[0.055, 7, 5]} /><meshStandardMaterial color="#e7c76d" roughness={0.85} /></mesh>)}
      </group>
      <group ref={crop} visible={false} position={[0, -0.42, 0]}><mesh><sphereGeometry args={[0.18, 8, 6]} /><meshStandardMaterial color="#7f9f52" roughness={0.85} /></mesh><mesh position={[0, 0.22, 0]}><boxGeometry args={[0.05, 0.34, 0.05]} /><meshStandardMaterial color="#d9b65f" roughness={0.9} /></mesh></group>
      <group ref={sapling} visible={false} position={[0, -0.44, 0]}><mesh position={[0, 0.18, 0]}><boxGeometry args={[0.05, 0.42, 0.05]} /><meshStandardMaterial color="#6a4a32" roughness={0.9} /></mesh><mesh position={[0, 0.45, 0]}><boxGeometry args={[0.3, 0.18, 0.3]} /><meshStandardMaterial color="#80a958" roughness={0.85} /></mesh></group>
    </group>
  );
}

function GatheringBillboard() {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const fx = getGatheringFx();
    const age = fx ? (getWorld().hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const visible = Boolean(fx && age >= 0 && age < GATHERING_DURATION);
    element.style.display = visible ? "grid" : "none";
    if (!fx || !visible) return;
    const profile = gatheringVisualProfile(fx.kind);
    const icon = fx.kind === "tilling" ? "HOE" : fx.kind === "sowing" ? "SEED" : fx.kind === "harvesting" ? "CROP" : "SAPLING";
    element.textContent = `${icon} · ${profile.label}`;
    element.style.borderColor = fx.success ? profile.primary : "#a85a42";
  });
  return (
    <Html position={[0, 3.2, 0]} center zIndexRange={[35, 0]} style={{ pointerEvents: "none" }}>
      <div ref={label} style={{ display: "none", placeItems: "center", minWidth: 96, padding: "7px 10px", border: "1px solid", borderRadius: 8, background: "rgba(20, 18, 15, 0.92)", boxShadow: "0 0 16px rgba(0, 0, 0, 0.55)", color: "#fff8e7", fontFamily: "serif", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", whiteSpace: "nowrap" }} />
    </Html>
  );
}

function CorpseBillboard() {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const world = getWorld();
    const fx = getCorpseFx();
    const age = fx ? corpseFxAge(world, fx) : Infinity;
    const visible = Boolean(fx && age >= 0 && age < CORPSE_DURATION);
    element.style.display = visible ? "grid" : "none";
    if (!fx || !visible) return;
    element.textContent = fx.kind === "skinning" ? "BLADE · SKINNING" : "SACK · LOOTING";
    element.style.borderColor = fx.kind === "skinning" ? "#d09a72" : "#ffd36a";
  });
  return (
    <Html position={[0, 3.2, 0]} center zIndexRange={[34, 0]} style={{ pointerEvents: "none" }}>
      <div ref={label} style={{ display: "none", placeItems: "center", minWidth: 104, padding: "7px 10px", border: "1px solid", borderRadius: 8, background: "rgba(20, 18, 15, 0.92)", boxShadow: "0 0 16px rgba(0, 0, 0, 0.55)", color: "#fff8e7", fontFamily: "serif", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", whiteSpace: "nowrap" }} />
    </Html>
  );
}

function ExtractionBillboard() {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const world = getWorld();
    const player = world.people.find((person) => person.isPlayer);
    const activeKind = player && !player.path.length
      ? world.player.intent.kind === "chop"
        ? "lumberjacking"
        : world.player.intent.kind === "mine"
          ? "mining"
          : null
      : null;
    const fx = getExtractionFx(world);
    const age = fx ? (world.hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const resultKind = fx && age >= 0 && age < EXTRACTION_DURATION ? fx.kind : null;
    const kind = activeKind ?? resultKind;
    element.style.display = kind ? "grid" : "none";
    if (!kind) return;
    const profile = extractionVisualProfile(kind);
    const tool = kind === "mining" ? "PICK" : world.player.wear.main === "knife" ? "KNIFE" : world.player.wear.main === "sword" ? "SWORD" : "AXE";
    element.textContent = `${tool} · ${profile.label.toUpperCase()}`;
    element.style.borderColor = fx && resultKind === kind && !fx.success ? "#a85a42" : profile.primary;
  });
  return (
    <Html position={[0, 3.2, 0]} center zIndexRange={[33, 0]} style={{ pointerEvents: "none" }}>
      <div ref={label} style={{ display: "none", placeItems: "center", minWidth: 112, padding: "7px 10px", border: "1px solid", borderRadius: 8, background: "rgba(20, 18, 15, 0.92)", boxShadow: "0 0 16px rgba(0, 0, 0, 0.55)", color: "#fff8e7", fontFamily: "serif", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", whiteSpace: "nowrap" }} />
    </Html>
  );
}

function ConstructionTool() {
  const hammer = useRef<Group>(null);
  useFrame(() => {
    const world = getWorld();
    const fx = getConstructionFx(world);
    const age = fx ? (world.hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const live = Boolean(fx && age >= 0 && age < CONSTRUCTION_DURATION);
    if (!hammer.current) return;
    hammer.current.visible = live;
    if (live) hammer.current.rotation.z = -0.25 - constructionPose(age).hammer * 0.68;
  });
  return (
    <group ref={hammer} visible={false} position={[0.02, -0.48, 0.04]}>
      <mesh position={[0, 0.24, 0]}><boxGeometry args={[0.065, 0.58, 0.065]} /><meshStandardMaterial color="#7a4e2b" roughness={0.88} /></mesh>
      <mesh position={[0, 0.55, 0]}><boxGeometry args={[0.34, 0.16, 0.16]} /><meshStandardMaterial color="#8f9699" metalness={0.55} roughness={0.34} /></mesh>
    </group>
  );
}

function ConstructionBillboard() {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const world = getWorld();
    const fx = getConstructionFx(world);
    const age = fx ? (world.hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const visible = Boolean(fx && age >= 0 && age < CONSTRUCTION_DURATION);
    element.style.display = visible ? "grid" : "none";
    if (!fx || !visible) return;
    element.textContent = `HAMMER · ${constructionLabel(fx.kind).toUpperCase()} RAISED`;
  });
  return (
    <Html position={[0, 3.2, 0]} center zIndexRange={[32, 0]} style={{ pointerEvents: "none" }}>
      <div ref={label} style={{ display: "none", placeItems: "center", minWidth: 126, padding: "7px 10px", border: "1px solid #e2b66f", borderRadius: 8, background: "rgba(20, 18, 15, 0.92)", boxShadow: "0 0 18px rgba(226, 182, 111, 0.32)", color: "#fff8e7", fontFamily: "serif", fontSize: 10, fontWeight: 700, letterSpacing: "0.09em", textTransform: "uppercase", whiteSpace: "nowrap" }} />
    </Html>
  );
}

function NpcInteractionBillboard({ p }: { p: Person }) {
  const label = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const element = label.current;
    if (!element) return;
    const world = getWorld();
    const fx = getNpcInteractionFx(world);
    const age = fx ? (world.hour - fx.at) * SECONDS_PER_HOUR : Infinity;
    const visible = Boolean(fx && fx.targetId === p.id && age >= 0 && age < NPC_INTERACTION_DURATION);
    element.style.display = visible ? "grid" : "none";
    if (!fx || !visible) return;
    element.textContent = NPC_INTERACTION_LABEL[fx.kind].toUpperCase();
    element.style.borderColor = fx.kind === "heal" ? "#a9d7cf" : fx.kind === "trade" || fx.kind === "bank" ? "#ffd36a" : "#d7c9a5";
  });
  return (
    <Html position={[0, 3.35, 0]} center zIndexRange={[31, 0]} style={{ pointerEvents: "none" }}>
      <div ref={label} style={{ display: "none", placeItems: "center", minWidth: 86, padding: "6px 9px", border: "1px solid", borderRadius: 8, background: "rgba(20, 18, 15, 0.92)", boxShadow: "0 0 16px rgba(0, 0, 0, 0.55)", color: "#fff8e7", fontFamily: "serif", fontSize: 10, fontWeight: 700, letterSpacing: "0.11em", textTransform: "uppercase", whiteSpace: "nowrap" }} />
    </Html>
  );
}

function Figure({
  p,
  selected,
  wear,
}: {
  p: Person;
  selected: boolean;
  wear: Partial<Record<WearSlot, ItemId>>;
}) {
  const authored = civicCharacterArt(p);
  const ghost0 = Boolean(p.ghost);
  // An Lor Xen: the shimmer renders as the same not-quite-there translucence.
  const faded = p.isPlayer && !ghost0 && getWorld().hour < (getWorld().player.invisUntil ?? 0);
  const ghost = ghost0 || faded;
  // The keep root already meets the fused floor top (+.51). Idle bob must
  // not lift/sink the soles; retain walking, stairs, NPC and ghost animation.
  const bob = p.isPlayer && !ghost && p.path.length === 0 && insideKeep(p.x, p.z) && !onKeepStairs(p.x, p.z) ? 0 : Math.sin(p.bob + bobPhase(p.id)) * (ghost ? 0.08 : 0.04);
  const walkSwing = p.path.length ? Math.sin(p.bob + bobPhase(p.id)) * 0.35 : 0;
  const root = useRef<Group>(null);
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const held = useRef<Group>(null);
  useFrame(() => {
    const w = getWorld();
    if (!p.isPlayer) {
      const live = w.people.find((person) => person.id === p.id) ?? p;
      const fx = getNpcInteractionFx(w);
      const age = fx ? (w.hour - fx.at) * SECONDS_PER_HOUR : Infinity;
      const active = Boolean(fx && fx.targetId === p.id && age >= 0 && age < NPC_INTERACTION_DURATION);
      const pose = active && fx ? npcInteractionPose(fx.kind, age) : { bow: 0, reach: 0, lift: 0, turn: 0 };
      if (root.current) {
        root.current.position.set(live.x, groundAt(live.x, live.z, live.story) + pose.lift, live.z);
        root.current.rotation.set(pose.bow, civicVisualYaw(live.facing, authored) + pose.turn, 0);
      }
      if (left.current) left.current.rotation.set(active ? 0.58 + pose.reach : walkSwing, active ? 0.28 : 0, active ? 0.72 : 0.12);
      if (right.current) right.current.rotation.set(active ? 0.62 + pose.reach : -walkSwing, active ? -0.28 : 0, active ? -0.72 : -0.12);
      return;
    }
    const you = w.people.find((x) => x.isPlayer);
    const healFx = getHealingFx();
    const healAge = healFx ? (w.hour - healFx.at) * SECONDS_PER_HOUR : Infinity;
    const healPose = healingPose(healAge);
    const healing = healAge >= 0 && healAge < HEALING_DURATION && healPose.wrap > 0;
    const tamePose = tamingPose(w.player.workT);
    const taming = Boolean(
      you &&
      !you.path.length &&
      w.player.intent.kind === "tame" &&
      w.player.workT < TAMING_DURATION,
    );
    const craftFx = getCraftFx();
    const craftAge = craftFx ? (w.hour - craftFx.at) * SECONDS_PER_HOUR : Infinity;
    const crafting = Boolean(craftFx && craftAge >= 0 && craftAge < CRAFTING_DURATION);
    const craftPose = craftFx ? craftingPose(craftFx.kind, craftAge) : { work: 0, strike: 0, stir: 0 };
    const gatheringFx = getGatheringFx();
    const gatheringAge = gatheringFx ? (w.hour - gatheringFx.at) * SECONDS_PER_HOUR : Infinity;
    const gathering = Boolean(gatheringFx && gatheringAge >= 0 && gatheringAge < GATHERING_DURATION);
    const gatherPose = gatheringFx ? gatheringPose(gatheringFx.kind, gatheringAge) : { work: 0, strike: 0, scatter: 0, pull: 0, settle: 0 };
    const corpseFx = getCorpseFx();
    const corpseAge = corpseFx ? corpseFxAge(w, corpseFx) : Infinity;
    const corpseWorking = Boolean(corpseFx && corpseAge >= 0 && corpseAge < CORPSE_DURATION);
    const corpseWorkPose = corpseFx ? corpsePose(corpseFx.kind, corpseAge) : { crouch: 0, lean: 0, reach: 0, cut: 0 };
    const constructionFx = getConstructionFx(w);
    const constructionAge = constructionFx ? (w.hour - constructionFx.at) * SECONDS_PER_HOUR : Infinity;
    const constructing = Boolean(constructionFx && constructionAge >= 0 && constructionAge < CONSTRUCTION_DURATION);
    const buildPose = constructionPose(constructionAge);
    const companionFx = getCompanionFx(w);
    const companionAge = companionFx ? (w.hour - companionFx.at) * SECONDS_PER_HOUR : Infinity;
    const companionTarget = companionFx ? w.fauna.find((creature) => creature.id === companionFx.targetId) : null;
    const companionNear = Boolean(
      companionFx &&
      companionTarget &&
      companionAge >= 0 &&
      companionAge < COMPANION_DURATION &&
      you &&
      Math.hypot(you.x - companionTarget.x, you.z - companionTarget.z) <= 5,
    );
    const companionWorkPose = companionFx ? companionPose(companionFx.kind, companionAge) : { hop: 0, bow: 0, turn: 0, stretch: 0 };
    const npcFx = getNpcInteractionFx(w);
    const npcAge = npcFx ? (w.hour - npcFx.at) * SECONDS_PER_HOUR : Infinity;
    const npcTarget = npcFx?.targetId ? w.people.find((person) => person.id === npcFx.targetId) : null;
    const npcNear = Boolean(npcFx && npcTarget && npcAge >= 0 && npcAge < NPC_INTERACTION_DURATION && you && Math.hypot(you.x - npcTarget.x, you.z - npcTarget.z) <= 5);
    const npcPose = npcFx ? npcInteractionPose(npcFx.kind, npcAge) : { bow: 0, reach: 0, lift: 0, turn: 0 };
    const personalFx = getPersonalActionFx(w);
    const personalAge = personalFx ? (w.hour - personalFx.at) * SECONDS_PER_HOUR : Infinity;
    const weaponEquipment = personalFx?.kind === "equipment" && personalFx.slot === "main" && weaponForm(personalFx.item) && personalAge >= 0 && personalAge < PERSONAL_ACTION_DURATION ? personalFx : null;
    const personal = Boolean(personalFx && personalAge >= 0 && personalAge < PERSONAL_ACTION_DURATION && !weaponEquipment);
    const form = weaponForm(weaponEquipment?.item ?? effectiveMain(w));
    const hitFx = getCombatFx();
    const hitAge = hitFx && hitFx.at === w.player.lastStrikeAt && hitFx.kind === "melee" ? (w.hour - hitFx.at) * SECONDS_PER_HOUR : Infinity;
    const weaponActive = Boolean(form && you && !you.ghost && !you.path.length && !healing && !taming && !crafting && !constructing && !companionNear && !npcNear && !personal && !gathering && !corpseWorking && (weaponEquipment || w.player.intent.kind === "none" || w.player.intent.kind === "hunt"));
    const weaponAction = weaponEquipment ? (weaponEquipment.direction === "equip" ? "draw" : "sheathe") : form && hitAge >= 0 && hitAge < WEAPON_PROFILES[form].recover ? "hit" : w.player.intent.kind === "hunt" ? "attack" : "idle";
    const weaponMotion = form && weaponActive ? weaponPose(form, weaponAction, weaponEquipment ? personalAge : weaponAction === "hit" ? hitAge : w.player.workT) : null;
    const personalPose = personalFx ? personalActionPose(personalFx, personalAge) : { crouch: 0, lean: 0, reach: 0, lift: 0 };
    const activeExtractionKind = !you?.path.length
      ? w.player.intent.kind === "chop"
        ? "lumberjacking"
        : w.player.intent.kind === "mine"
          ? "mining"
          : null
      : null;
    const extractionKind = activeExtractionKind;
    const extracting = extractionKind !== null;
    const extractPose = extractionPose(extractionKind ?? "lumberjacking", w.player.workT);
    if (you && root.current) {
      // Vas Hur Por: the wind carries — a lift like the ghost's, with a slow swell.
      const aloft = w.hour < (w.player.flyUntil ?? 0);
      const flyLift = aloft ? 0.55 + Math.sin(w.hour * SECONDS_PER_HOUR * 2.2) * 0.06 : 0;
      root.current.position.set(
        you.x,
        groundAt(you.x, you.z, you.story) + keepPlayerOffset(you.x, you.z) + (you.ghost ? 0.32 : 0) + flyLift - healPose.crouch - corpseWorkPose.crouch - (constructing ? buildPose.crouch : 0) - (extracting ? extractPose.crouch : 0) - (personal ? personalPose.crouch : 0),
        you.z,
      );
      root.current.rotation.x = healPose.lean + corpseWorkPose.lean + (constructing ? buildPose.lean : 0) + (companionNear ? companionWorkPose.bow * 0.6 : 0) + (npcNear ? npcPose.bow : 0) + (extracting ? extractPose.swing * 0.12 : 0) + (taming ? tamePose.bow : 0) + (crafting ? craftPose.work * 0.14 : 0) + (gathering ? gatherPose.work * 0.2 : 0) + (personal ? personalPose.lean : 0);
      root.current.rotation.y = playerVisualYaw(you.facing);
    }
    const it = w.player.intent;
    const idle = Boolean(you && !you.ghost && !you.path.length);
    const chopping =
      idle &&
      (it.kind === "chop" ||
        it.kind === "mine" ||
        it.kind === "plant" ||
        it.kind === "harvest" ||
        it.kind === "till");
    const casting = idle && it.kind === "cast";
    const fishing = idle && it.kind === "fish";
    const castLine = fishing ? Math.sin(Math.min(1, w.player.workT / 0.6) * Math.PI) : 0;
    const hunting = idle && it.kind === "hunt";
    const bowing = hunting && w.player.wear.main === "bow";
    const draw = bowing ? bowDrawAmount(w.player.workT) : 0;
    if (held.current) held.current.visible = !casting && !healing && !taming && !crafting && !constructing && !companionNear && !npcNear && !personal && (!gathering || gatheringFx?.kind === "tilling") && (!corpseWorking || corpseFx?.kind === "skinning");
    if (left.current) {
      if (personal && personalFx) {
        const eating = personalFx.kind === "eat";
        const low = personalFx.kind === "ground" || personalFx.kind === "chest";
        left.current.rotation.set(eating ? 1.16 : 0.72 + personalPose.reach * 0.55, 0.36, eating ? 0.9 : 0.68 + (low ? 0.2 : 0));
      } else if (healing) {
        left.current.rotation.set(0.98, 0.48, 1.02);
      } else if (taming) {
        left.current.rotation.set(0.72 + tamePose.reach * 0.25, 0.36, 0.82 + tamePose.reach * 0.2);
      } else if (crafting && craftFx) {
        left.current.rotation.set(craftFx.kind === "smithing" ? 0.72 : 0.9, 0.34, craftFx.kind === "cooking" ? 0.82 : 0.62);
      } else if (gathering && gatheringFx) {
        left.current.rotation.set(gatheringFx.kind === "tilling" ? 0.7 : 1.02, 0.38, gatheringFx.kind === "harvesting" ? 0.94 : 0.7);
      } else if (corpseWorking) {
        left.current.rotation.set(0.88 + corpseWorkPose.reach * 0.35, 0.4, 0.82 + corpseWorkPose.reach * 0.22);
      } else if (constructing) {
        left.current.rotation.set(0.82 + buildPose.lift * 0.34, 0.38, 0.72 + buildPose.lift * 0.28);
      } else if (companionNear && companionFx) {
        const reach = companionFx.kind === "feed" ? 1.08 : companionFx.kind === "release" ? 0.82 : 0.68;
        left.current.rotation.set(reach + companionWorkPose.hop * 0.35, 0.42, 0.84 + companionWorkPose.turn * 0.25);
      } else if (npcNear) {
        left.current.rotation.set(0.62 + npcPose.reach * 0.72, 0.38, 0.68 + npcPose.reach * 0.38);
      } else if (extracting) {
        left.current.rotation.set(0.45 + extractPose.brace * 0.75, extractionKind === "lumberjacking" ? 0.42 : 0.16, extractionKind === "lumberjacking" ? 0.72 : 0.42);
      } else if (fishing) {
        left.current.rotation.set(0.72 + castLine * 0.18, 0.28, 0.74);
      } else if (casting) {
        const u = Math.min(1, w.player.workT / 0.26);
        const e = u * u * (3 - 2 * u);
        left.current.rotation.set(
          walkSwing * (1 - e) + 1.1 * e,
          0.28 * e,
          0.12 * (1 - e) + 1.08 * e,
        );
      } else if (bowing) {
        left.current.rotation.set(0.88 + draw * 0.32, 0.42, 0.72 + draw * 0.22);
      } else if (hunting) {
        left.current.rotation.set(-0.42, 0.18, 0.38);
      } else {
        left.current.rotation.set(walkSwing, 0, 0.12);
      }
    }
    if (right.current) {
      right.current.position.z = weaponMotion ? -weaponMotion.reach : 0;
      if (weaponMotion) {
        right.current.rotation.set(weaponMotion.pitch, weaponMotion.yaw, weaponMotion.roll);
        if (root.current) root.current.rotation.x += weaponMotion.lean;
      } else if (personal && personalFx) {
        const eating = personalFx.kind === "eat";
        const low = personalFx.kind === "ground" || personalFx.kind === "chest";
        right.current.rotation.set(eating ? 1.35 - personalPose.reach * 0.34 : 0.72 + personalPose.reach * 0.62, -0.36, eating ? -0.96 : -0.68 - (low ? 0.2 : 0));
      } else if (healing) {
        right.current.rotation.set(1.08, -0.5, -1.02);
      } else if (taming) {
        right.current.rotation.set(
          0.72 + tamePose.reach * 0.25,
          -0.36,
          -0.82 - tamePose.reach * 0.2,
        );
      } else if (crafting && craftFx) {
        const pitch = craftFx.kind === "smithing"
          ? -0.55 + craftPose.strike * 1.75
          : craftFx.kind === "carpentry"
            ? 0.85 + Math.sin(craftAge * 26) * 0.28 * craftPose.work
            : 0.9 + craftPose.stir * 0.2;
        right.current.rotation.set(pitch, -0.3, craftFx.kind === "cooking" ? -0.92 : -0.58);
      } else if (gathering && gatheringFx) {
        const pitch = gatheringFx.kind === "tilling" ? -0.65 + gatherPose.strike * 1.8 : gatheringFx.kind === "sowing" ? 0.65 + gatherPose.scatter * 0.55 : gatheringFx.kind === "harvesting" ? 1.2 - gatherPose.pull * 0.55 : 0.95 + gatherPose.settle * 0.25;
        right.current.rotation.set(pitch, -0.35, gatheringFx.kind === "sowing" ? -1.05 : -0.72);
      } else if (corpseWorking && corpseFx) {
        const pitch = corpseFx.kind === "skinning" ? 0.7 + corpseWorkPose.cut * 0.55 : 0.92 - corpseWorkPose.reach * 0.42;
        right.current.rotation.set(pitch, -0.38, -0.82 - corpseWorkPose.reach * 0.18);
      } else if (constructing) {
        right.current.rotation.set(0.4 + buildPose.hammer * 0.9, -0.28, -0.62);
      } else if (companionNear && companionFx) {
        const reach = companionFx.kind === "feed" ? 1.12 : companionFx.kind === "release" ? 0.6 + Math.sin(companionAge * 16) * 0.32 : 0.72;
        right.current.rotation.set(reach, -0.42, -0.84 - companionWorkPose.turn * 0.3);
      } else if (npcNear) {
        right.current.rotation.set(0.66 + npcPose.reach * 0.78, -0.38, -0.72 - npcPose.reach * 0.34);
      } else if (extracting) {
        const pitch = extractionKind === "lumberjacking" ? 0.35 - extractPose.swing * 1.95 : 0.62 - extractPose.swing * 2.2;
        right.current.rotation.set(pitch, extractionKind === "lumberjacking" ? 0.3 : -0.12, extractionKind === "lumberjacking" ? -0.42 - extractPose.twist : -0.3);
      } else if (chopping) {
        const pitch = workPitch(w.player.workT);
        right.current.rotation.set(pitch, 0.18, -0.22);
      } else if (fishing) {
        right.current.rotation.set(0.48 - castLine * 1.1, -0.18, -0.5);
      } else if (casting) {
        const u = Math.min(1, w.player.workT / 0.26);
        const e = u * u * (3 - 2 * u);
        right.current.rotation.set(
          -walkSwing * (1 - e) + 1.1 * e,
          -0.28 * e,
          -0.12 * (1 - e) - 1.08 * e,
        );
      } else if (bowing) {
        right.current.rotation.set(0.82 + draw * 0.5, -0.38 - draw * 0.22, -0.84 - draw * 0.32);
      } else if (hunting) {
        right.current.rotation.set(meleeSwingPitch(w.player.workT), 0.28, -0.42);
      } else {
        right.current.rotation.set(-walkSwing, 0, -0.12);
      }
    }
  });
  const look = resolveLook(p.look);
  const wornParts = ghost ? [] : partsById(p.look?.parts);
  const chest =
    (p.isPlayer && wear.chest && WEAR_HEX[wear.chest]) ||
    (p.isPlayer ? look.garb : CLASS_META[p.cls].color);
  const legs = (p.isPlayer && wear.legs && WEAR_HEX[wear.legs]) || "#3a342e";
  const feet = (p.isPlayer && wear.feet && WEAR_HEX[wear.feet]) || "#2e241c";
  const hands = (p.isPlayer && wear.hands && WEAR_HEX[wear.hands]) || look.skin;
  const hood = p.isPlayer
    ? wear.head
    : p.cls === "mage" || p.role === "healer"
      ? "hood"
      : p.cls === "warrior"
        ? "helm"
        : null;
  const hoodColor =
    (hood && WEAR_HEX[hood as ItemId]) ||
    (p.role === "healer" ? "#ece6d8" : hood === "helm" ? "#9a9286" : "#6a3a32");
  const cloak =
    ghost ||
    (p.isPlayer
      ? Boolean(wear.cloak)
      : p.cls === "mage" || p.role === "healer" || p.cls === "ranger");
  const cloakColor = ghost
    ? "#ece6d8"
    : (p.isPlayer && wear.cloak && WEAR_HEX[wear.cloak]) ||
      (p.role === "healer" ? "#ece6d8" : p.cls === "ranger" ? "#6a7a48" : "#a85a42");
  const hover = ghost ? 0.32 : 0;
  const firstPerson = useGraphicsSettings().firstPerson;
  const figure = useGraphicsSettings().figure;
  // A chosen body replaces the adventurer for the player only, once its asset is in memory.
  const custom: CustomFigureId | null = figure === "adventurer" ? null : figure;
  const customReady = useCustomFigureReady(p.isPlayer ? custom : null);

  return (
    <RowanCharacterProvider enabled={authored} skin={look.skin} hair={look.hairColor} ghost={ghost}>
    <group name={p.isPlayer ? "emberhall-player-figure" : "emberhall-npc-figure"} ref={root} visible={!(p.isPlayer && firstPerson)} position={[p.x, groundAt(p.x, p.z, p.story) + (p.isPlayer ? keepPlayerOffset(p.x, p.z) : 0) + hover, p.z]} rotation={[0, civicVisualYaw(p.facing, authored), 0]}>
      {!ghost && (
        <mesh name="character-contact-shadow" rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]} raycast={() => {}}>
          <planeGeometry args={[0.88, 0.88]} />
          <meshBasicMaterial map={getContactShadowTexture()} transparent opacity={0.58} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
        </mesh>
      )}
      {authored && !customReady && <TinyGladeHero p={p} ghost={ghost} mainHand={wear.main} offHand={wear.off} hasCloak={Boolean(cloak)} />}
      {authored && customReady && custom && <CustomFigure id={custom} p={p} ghost={ghost} />}
      <group visible={!authored}>
      {cloak && (
        <mesh position={[0, FIGURE.cloak.y + bob, FIGURE.cloak.z]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="cloak" size={FIGURE.cloak.size} authored={authored} />
          <Mat color={cloakColor} ghost={ghost} />
        </mesh>
      )}
      <mesh position={[-FIGURE.leg.x, FIGURE.leg.y + bob, 0]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="leg" side={-1} size={FIGURE.leg.size} authored={authored} />
        <Mat color={legs} ghost={ghost} />
      </mesh>
      <mesh position={[FIGURE.leg.x, FIGURE.leg.y + bob, 0]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="leg" size={FIGURE.leg.size} authored={authored} />
        <Mat color={legs} ghost={ghost} />
      </mesh>
      <mesh position={[-FIGURE.foot.x, FIGURE.foot.y + bob, FIGURE.foot.z]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="foot" side={-1} size={FIGURE.foot.size} authored={authored} />
        <Mat color={feet} ghost={ghost} />
      </mesh>
      <mesh position={[FIGURE.foot.x, FIGURE.foot.y + bob, FIGURE.foot.z]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="foot" size={FIGURE.foot.size} authored={authored} />
        <Mat color={feet} ghost={ghost} />
      </mesh>
      <mesh position={[0, FIGURE.torso.y + bob, 0]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="torso" size={FIGURE.torso.size} authored={authored} />
        <Mat color={chest} ghost={ghost} />
        <AuthoredCharacterTunic color={chest} authored={authored} ghost={ghost} />
      </mesh>
      <group ref={left} position={[-FIGURE.arm.x, FIGURE.arm.y + bob, 0]} rotation={[walkSwing, 0, 0.12]}>
        <mesh position={[0, FIGURE.armMesh.y, 0]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="arm" side={-1} size={FIGURE.arm.size} authored={authored} />
          <Mat color={chest} ghost={ghost} />
        </mesh>
        <mesh position={[0, FIGURE.hand.y, 0]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="hand" side={-1} size={FIGURE.hand.size} authored={authored} />
          <Mat color={hands} ghost={ghost} />
        </mesh>
        {p.isPlayer && !ghost && <PalmFlame />}
        {p.isPlayer && wear.off && <Shield id={wear.off} ghost={ghost} />}
      </group>
      <group name="weapon-arm" ref={right} position={[FIGURE.arm.x, FIGURE.arm.y + bob, 0]} rotation={[-walkSwing, 0, -0.12]}>
        <mesh position={[0, FIGURE.armMesh.y, 0]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="arm" size={FIGURE.arm.size} authored={authored} />
          <Mat color={chest} ghost={ghost} />
        </mesh>
        <mesh position={[0, FIGURE.hand.y, 0]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="hand" size={FIGURE.hand.size} authored={authored} />
          <Mat color={hands} ghost={ghost} />
        </mesh>
        <group name="weapon-held" ref={held}>{p.isPlayer && wear.main && <Held id={wear.main} ghost={ghost} />}</group>
        {p.isPlayer && !ghost && <><StowingWeapon form="dagger" /><StowingWeapon form="spear" /><StowingWeapon form="war_axe" /></>}
        {p.isPlayer && !ghost && <CraftingTool />}
        {p.isPlayer && !ghost && <GatheringTool />}
        {p.isPlayer && !ghost && <ConstructionTool />}
        {p.isPlayer && !ghost && <PalmFlame />}
      </group>
      <mesh position={[0, FIGURE.head.y + bob, 0]} castShadow={!ghost}>
        <AuthoredCharacterGeometry part="head" size={FIGURE.head.size} authored={authored} />
        <Mat color={look.skin} ghost={ghost} />
        <AuthoredCharacterFace skin={look.skin} authored={authored} ghost={ghost} />
      </mesh>
      {!hood && (
        <group position={[0, bob, 0]}>
          <HairMeshes look={look} ghost={ghost} authored={authored} />
        </group>
      )}
      {hood === "helm" || hood === "cap" ? (
        <mesh position={[0, FIGURE.helm.y + bob, 0]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="helm" size={FIGURE.helm.size} authored={authored} />
          <Mat color={hoodColor} ghost={ghost} />
        </mesh>
      ) : hood ? (
        <mesh position={[0, FIGURE.hood.y + bob, FIGURE.hood.z]} castShadow={!ghost}>
          <AuthoredCharacterGeometry part="hood" size={FIGURE.hood.size} authored={authored} />
          <Mat color={hoodColor} ghost={ghost} />
        </mesh>
      ) : null}
      {p.isPlayer && !ghost && (
        <mesh position={[0, FIGURE.belt.y + bob, FIGURE.belt.z]} castShadow>
          <AuthoredCharacterGeometry part="belt" size={FIGURE.belt.size} authored={authored} />
          <meshStandardMaterial color="#c9a36a" roughness={0.7} />
        </mesh>
      )}
      {wornParts.map((part) => {
        const { at, voxel } = SLOT_ANCHOR[part.slot];
        return part.voxels.map((v, i) => (
          <mesh
            key={`${part.id}-${i}`}
            position={[at[0] + v.x * voxel, at[1] + v.y * voxel + bob, at[2] + v.z * voxel]}
            castShadow
          >
            <boxGeometry args={[voxel, voxel, voxel]} />
            <Mat color={v.c} ghost={false} />
          </mesh>
        ));
      })}
      {p.isPlayer && !ghost && <BandageWrap />}
      {p.isPlayer && !ghost && <BandageBillboard />}
      {p.isPlayer && !ghost && <CraftingBillboard />}
      {p.isPlayer && !ghost && <GatheringBillboard />}
      {p.isPlayer && !ghost && <CorpseBillboard />}
      {p.isPlayer && !ghost && <ExtractionBillboard />}
      {p.isPlayer && !ghost && <ConstructionBillboard />}
      {!p.isPlayer && <NpcInteractionBillboard p={p} />}
      {p.isPlayer && !ghost && <MeleeSwingArc />}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.34, 0.46, 16]} />
          <meshBasicMaterial color={ghost ? "#d8d4cc" : "#c9a36a"} transparent opacity={0.8} />
        </mesh>
      )}
      {ghost && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.18, 0.28, 12]} />
          <meshBasicMaterial color="#ece6d8" transparent opacity={0.35} />
        </mesh>
      )}
      </group>
    </group>
    </RowanCharacterProvider>
  );
}

export function People() {
  const people = useGame((s) => s.snap.people);
  const selected = useGame((s) => s.selectedId);
  const baseWear = useGame((s) => s.snap.player?.wear ?? {});
  const rareMain = useGame(s => s.snap.player.rares.find(r => r.uid === s.snap.player.wearRare.main)?.base);
  const rareOff = useGame(s => s.snap.player.rares.find(r => r.uid === s.snap.player.wearRare.off)?.base);
  const wear = { ...baseWear, main: rareMain ?? baseWear.main, off: rareOff ?? baseWear.off };
  return (
    <group>
      {people.map((p) => (
        <Figure key={p.id} p={p} selected={selected === p.id} wear={p.isPlayer ? wear : {}} />
      ))}
    </group>
  );
}
