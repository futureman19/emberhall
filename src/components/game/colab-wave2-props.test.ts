import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  WAVE2_ASSET_IDS,
  WAVE2_PLACEMENTS,
  wave2GlbUrl,
} from "./colab-wave2-props-data.ts";

const PUBLIC_ROOT = new URL("../../../public/", import.meta.url);

describe("colab-wave2-props", () => {
  it("wires all 18 Wave 2 assets with existing GLBs and valid placements", () => {
    expect(WAVE2_ASSET_IDS).toHaveLength(18);
    const placedIds = new Set(WAVE2_PLACEMENTS.map((p) => p.id));
    for (const id of WAVE2_ASSET_IDS) {
      expect(placedIds.has(id)).toBe(true);
      const glbPath = fileURLToPath(new URL(`.${wave2GlbUrl(id)}`, PUBLIC_ROOT));
      expect(existsSync(glbPath), `Missing GLB on disk: ${glbPath}`).toBe(true);
    }
    for (const p of WAVE2_PLACEMENTS) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
      expect((p.scale ?? 1) > 0).toBe(true);
    }
  });
});
