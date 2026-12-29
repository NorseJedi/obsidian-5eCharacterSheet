// Items with the less common shapes of the 5etools data: a mastery with a note, and copies that remove fields.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCompendium } from "../src/data/build.ts";
import { FILES } from "./fixtures/fivetools.ts";

const base = { source: "XPHB", edition: "one", rarity: "none" };
const files: Record<string, unknown> = {
  ...FILES,
  "items.json": {
    item: [
      { ...base, name: "Psychic Blade", type: "M", weaponCategory: "simple", property: ["F|XPHB"], mastery: [{ uid: "Vex|XPHB", note: "it doesn't count" }], dmg1: "1d6", dmgType: "Y" },
      { ...base, name: "Wand", type: "WD|DMG", rarity: "rare", reqAttune: true, weight: 1, entries: ["Magic."] },
      { ...base, name: "Device", _copy: { name: "Wand", source: "XPHB", _mod: { type: "remove", reqAttune: "remove", weight: "remove" } } },
    ],
  },
};

test("items with a noted mastery or removed fields are imported", async () => {
  const warnings: string[] = [];
  const data = await buildCompendium({ read: async (p: string) => structuredClone(files[p]), edition: "2024", warn: (m: string) => warnings.push(m) });
  const item = (name: string) => data.items.find((i) => i.name === name)!;
  assert.deepEqual(warnings, []);
  assert.deepEqual(item("Psychic Blade").mastery, ["Vex"]);
  assert.deepEqual([item("Wand").attunement, item("Wand").weight], [true, 1]);
  assert.deepEqual([item("Device").attunement, item("Device").weight, item("Device").kind], [false, null, "gear"]);
});
