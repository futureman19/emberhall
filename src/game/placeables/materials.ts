import type { Block } from "./types.ts";

export const PALETTE: Record<
  Block,
  { color: string; roughness: number; metalness: number; opacity: number; emissive?: string; emissiveIntensity?: number }
> = {
  timber: { color: "#6a4a32", roughness: 0.9, metalness: 0, opacity: 1 },
  dark: { color: "#3a2818", roughness: 0.88, metalness: 0, opacity: 1 },
  cobble: { color: "#848674", roughness: 0.93, metalness: 0, opacity: 1 },
  wool: { color: "#b45a42", roughness: 0.86, metalness: 0, opacity: 1 },
  gold: { color: "#d4ad6e", roughness: 0.46, metalness: 0.3, opacity: 1 },
  glass: { color: "#f2ead8", roughness: 0.22, metalness: 0.05, opacity: 0.44 },
  thatch: { color: "#9c8254", roughness: 0.94, metalness: 0, opacity: 1 },
  stone: { color: "#a29f8d", roughness: 0.92, metalness: 0, opacity: 1 },
  coal: { color: "#1c1a16", roughness: 0.95, metalness: 0, opacity: 1 },
  soil: { color: "#563e2a", roughness: 0.96, metalness: 0, opacity: 1 },
  leaf: { color: "#6c874a", roughness: 0.90, metalness: 0, opacity: 1 },
};
