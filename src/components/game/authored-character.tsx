import { BackSide, Color } from "three";
import { useRowan } from "./rowan-character-context.ts";
import { useCharacterGeometry, type CharacterPart } from "./authored-character-data.ts";

function StylizedCharacterPart({ part, size }: { part: CharacterPart; size: readonly [number, number, number] }) {
  const [w, h, d] = size;
  if (part === "head") {
    return <sphereGeometry args={[Math.max(w, h, d) * 0.56, 18, 14]} />;
  }
  if (part === "torso") {
    const r = Math.min(w, d) * 0.48;
    return <capsuleGeometry args={[r, Math.max(0.05, h - r * 1.6), 8, 14]} />;
  }
  if (part === "arm" || part === "leg") {
    const r = Math.min(w, d) * 0.52;
    return <capsuleGeometry args={[r, Math.max(0.04, h - r * 1.8), 6, 10]} />;
  }
  if (part === "hand" || part === "foot") {
    return <sphereGeometry args={[Math.max(w, h, d) * 0.55, 12, 10]} />;
  }
  if (part.startsWith("hair_")) {
    return <sphereGeometry args={[Math.max(w, h, d) * 0.54, 14, 10]} />;
  }
  return <boxGeometry args={[...size]} />;
}

export function AuthoredCharacterGeometry({ part, size }: {
  part: CharacterPart; size: readonly [number, number, number]; authored?: boolean; side?: number;
}) {
  return <StylizedCharacterPart part={part} size={size} />;
}

const noPick = () => {};
/** Head-local details: the character looks down negative Z, not toward the hair. */
export function AuthoredCharacterFace({ skin, authored = true, ghost = false }: {
  skin: string; authored?: boolean; ghost?: boolean;
}) {
  const geometry = useCharacterGeometry(authored);
  if (!geometry?.head || ghost) return null;
  return (
    <group>
      {/* Subtle inverted-hull ink outline for storybook readability */}
      <mesh raycast={noPick}>
        <sphereGeometry args={[0.255, 16, 12]} />
        <meshBasicMaterial color="#1c1614" side={BackSide} />
      </mesh>
      {[-0.095, 0.095].map(x => (
        <group key={x} position={[x, 0.02, -0.214]}>
          {/* Expressive cartoon eye */}
          <mesh scale={[0.036, 0.046, 0.016]} raycast={noPick}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#1f1816" roughness={0.35} />
          </mesh>
          {/* Crisp catchlight */}
          <mesh position={[-0.01, 0.015, -0.014]} raycast={noPick}>
            <sphereGeometry args={[0.011, 8, 6]} />
            <meshBasicMaterial color="#fff8e8" />
          </mesh>
          {/* Cute eyebrow */}
          <mesh position={[0, 0.058, -0.004]} rotation={[0, 0, x < 0 ? 0.12 : -0.12]} raycast={noPick}>
            <boxGeometry args={[0.056, 0.014, 0.012]} />
            <meshStandardMaterial color="#2b211c" roughness={0.8} />
          </mesh>
          {/* Rosy cheek */}
          <mesh position={[x < 0 ? -0.028 : 0.028, -0.048, -0.002]} scale={[0.028, 0.016, 0.01]} raycast={noPick}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#e88574" roughness={0.85} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.028, -0.222]} scale={[0.03, 0.026, 0.026]} raycast={noPick}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color={skin} roughness={0.75} />
      </mesh>
    </group>
  );
}

/** Torso-local seams share the selected garb/equipment color and never pick. */
export function AuthoredCharacterTunic({ color, authored = true, ghost = false }: {
  color: string; authored?: boolean; ghost?: boolean;
}) {
  const geometry = useCharacterGeometry(authored);
  const rowan = useRowan();
  if (!geometry?.torso || ghost || (authored && rowan.geometry)) return null;
  const seam = new Color(color).multiplyScalar(0.67);
  return (
    <group>
      {[-1, 1].map(side => (
        <mesh key={side} position={[side * 0.04, 0.13, -0.153]} rotation={[0, 0, side * -0.55]} raycast={noPick}>
          <boxGeometry args={[0.018, 0.1, 0.012]} />
          <meshStandardMaterial color={seam} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}
