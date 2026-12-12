import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PAINTED_ITEM_ICON, PAINTED_SKILL_ICON, RPG_UI_CHROME, HUD_ACTION_ICON } from "./rpg-icon-map.ts";

const PUBLIC_ROOT = new URL("../../../public/", import.meta.url);

test("rpg-icon-map resolves every painted item icon, skill icon, and UI chrome asset on disk", () => {
  const urls = [
    ...Object.values(PAINTED_ITEM_ICON),
    ...Object.values(PAINTED_SKILL_ICON),
    ...Object.values(RPG_UI_CHROME),
    ...Object.values(HUD_ACTION_ICON),
  ];
  assert.ok(urls.length >= 58);
  for (const url of urls) {
    if (!url) continue;
    const diskPath = fileURLToPath(new URL(`.${url}`, PUBLIC_ROOT));
    assert.ok(existsSync(diskPath), `Missing RPG icon asset on disk: ${diskPath}`);
  }
});
