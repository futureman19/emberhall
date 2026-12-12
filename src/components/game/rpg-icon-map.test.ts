import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PAINTED_ITEM_ICON, PAINTED_SKILL_ICON, RPG_UI_CHROME } from "./rpg-icon-map.ts";

const PUBLIC_ROOT = new URL("../../../public/", import.meta.url);

describe("rpg-icon-map", () => {
  it("resolves every painted item icon, skill icon, and UI chrome asset on disk", () => {
    const urls = [
      ...Object.values(PAINTED_ITEM_ICON),
      ...Object.values(PAINTED_SKILL_ICON),
      ...Object.values(RPG_UI_CHROME),
    ];
    expect(urls.length).toBeGreaterThanOrEqual(50);
    for (const url of urls) {
      if (!url) continue;
      const diskPath = fileURLToPath(new URL(`.${url}`, PUBLIC_ROOT));
      expect(existsSync(diskPath), `Missing RPG icon asset on disk: ${diskPath}`).toBe(true);
    }
  });
});
