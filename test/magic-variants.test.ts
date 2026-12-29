// Magic items made from a base item (magicvariants.json): "+1 Weapon" gives "+1 Longsword" and so on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCompendium, type BrewEntry, type BuildOptions } from "../src/data/build.ts";
import { Linker } from "../src/data/links.ts";
import * as E from "../src/rules/engine.ts";
import { FILES } from "./fixtures/fivetools.ts";

const one = { source: "XPHB", edition: "one", rarity: "none" };
const base = (FILES["items-base.json"] as { baseitem: object[] }).baseitem;
const files: Record<string, unknown> = {
  ...FILES,
  "items-base.json": {
    ...FILES["items-base.json"] as object,
    baseitem: [
      ...base,
      { ...one, name: "Net", type: "R|XPHB", weaponCategory: "martial", weapon: true, net: true },
      { ...one, name: "Arrow", type: "A|XPHB", weight: 0.05 },
      { ...one, name: "Arrows (20)", type: "A|XPHB", packContents: [{ item: "arrow|xphb", quantity: 20 }] },
      { ...one, name: "Plate Armor", type: "HA|XPHB", ac: 18, strength: "15", stealth: true, armor: true, weight: 65, value: 150000 },
      { ...one, name: "Hide Armor", type: "MA|XPHB", ac: 12, armor: true },
    ],
  },
  "magicvariants.json": {
    magicvariant: [
      { name: "+1 Weapon", edition: "classic", type: "GV|DMG", requires: [{ weapon: true }], inherits: { namePrefix: "+1 ", source: "DMG", rarity: "uncommon", bonusWeapon: "+1", reprintedAs: ["+1 Weapon|XDMG"] } },
      { name: "+1 Weapon", type: "GV|XDMG", requires: [{ weapon: true }], excludes: { net: true }, inherits: { namePrefix: "+1 ", source: "XDMG", rarity: "uncommon", bonusWeapon: "+1", srd52: true } },
      { name: "+1 Ammunition", type: "GV|XDMG", requires: [{ type: "A|XPHB" }], inherits: { namePrefix: "+1 ", source: "XDMG", rarity: "uncommon", bonusWeapon: "+1" } },
      { name: "+1 Armor", type: "GV|XDMG", requires: [{ type: "MA|XPHB" }, { type: "HA|XPHB" }], inherits: { namePrefix: "+1 ", source: "XDMG", rarity: "rare", bonusAc: "+1" } },
      { name: "Mithral Armor", type: "GV|XDMG", requires: [{ type: "MA|XPHB" }, { type: "HA|XPHB" }], excludes: { name: ["Hide Armor"] }, inherits: { namePrefix: "Mithral ", source: "XDMG", rarity: "uncommon", strength: null, stealth: false } },
      { name: "Barding", type: "GV|DMG", requires: [{ armor: true }], inherits: { nameSuffix: " Barding", nameRemove: " Armor", source: "PHB", type: "TAH", rarity: "none", weightMult: 2 } },
      { name: "Weapon of Warning", type: "GV|XDMG", requires: [{ weaponCategory: "martial" }], excludes: { net: true }, inherits: { nameSuffix: " of Warning", source: "XDMG", rarity: "uncommon", reqAttune: true } },
      { name: "Blade of the Guardian", source: "AU", requires: [{ name: "Longsword", source: "XPHB" }], _copy: { name: "Weapon of Warning", source: "XDMG", _mod: { "inherits.source": { mode: "setProp", value: "AU" }, "inherits.nameSuffix": { mode: "setProp", value: " of the Guardian" }, "inherits.reqAttune": "remove" } } },
    ],
  },
};
const build = (o: Partial<BuildOptions> = {}, from = files) => buildCompendium({ read: async (p: string) => structuredClone(from[p]), edition: "2024", ...o });
const variants = (d: E.Compendium) => d.items.filter((i) => i.variant).map((i) => `${i.name}|${i.source}`).sort();

test("each variant is made from the base items it fits", async () => {
  const d = await build();
  assert.deepEqual(variants(d), [
    "+1 Arrow|XDMG", "+1 Hide Armor|XDMG", "+1 Longsword|XDMG", "+1 Plate Armor|XDMG",
    "Hide Barding|PHB", "Longsword of Warning|XDMG", "Longsword of the Guardian|AU", "Mithral Plate Armor|XDMG", "Plate Barding|PHB",
  ]);
  const item = (name: string) => d.items.find((i) => i.name === name)!;
  const sword = item("+1 Longsword");
  assert.deepEqual([sword.kind, sword.dmg1, sword.dmg2, sword.bonusWeapon, sword.mastery, sword.weight, sword.value, sword.rarity, sword.attunement],
    ["weapon", "1d8", "1d10", 1, ["Sap"], 3, null, "uncommon", false]);
  assert.deepEqual([item("+1 Plate Armor").ac, item("+1 Plate Armor").bonusAc, item("+1 Plate Armor").strength], [18, 1, 15]);
  assert.deepEqual([item("Mithral Plate Armor").strength, item("Mithral Plate Armor").stealth], [null, false]);
  assert.deepEqual([item("Plate Barding").kind, item("Plate Barding").weight], ["gear", 130]);
  // the copy changes its own fields, not those of what it copies
  assert.deepEqual([item("Longsword of the Guardian").attunement, item("Longsword of Warning").attunement], [false, true]);
});

test("each edition has its own variants, and the SRD data none", async () => {
  assert.deepEqual(variants(await build({ edition: "2014" })), ["+1 Longsword|DMG"]);
  assert.deepEqual(variants(await build({ srdOnly: true })), []);
});

test("5etools data without magicvariants.json still imports", async () => {
  const warnings: string[] = [];
  const read = async (p: string) => { if (p === "magicvariants.json") throw new Error("missing"); return structuredClone(files[p]); };
  const d = await build({ read, warn: (m) => warnings.push(m) });
  assert.ok(d.items.some((i) => i.name === "Longsword"));
  assert.match(warnings.join(), /^magicvariants\.json: not found/);
});

test("homebrew variants are told by the items made from them", async () => {
  const entries: BrewEntry[] = [];
  const magicvariant = [
    { name: "Singing Weapon", requires: [{ sword: true }, { name: "Longsword" }], inherits: { namePrefix: "Singing ", source: "HB", edition: "one", rarity: "rare" }, edition: "one" },
    { name: "Odd Weapon", requires: [{ odd: true }], inherits: { namePrefix: "Odd ", source: "HB" }, edition: "one" },
  ];
  await build({ homebrew: [{ file: "hb.json", json: { _meta: { sources: [{ json: "HB", full: "Homebrew" }] }, magicvariant } }], brewEntry: (e) => entries.push(e) });
  assert.deepEqual(entries.map((e) => [e.name, e.source, e.reason]), [["Singing Longsword", "HB", null], ["Odd Weapon", "HB", "no base item it is for"]]);
});

test("a variant links to its heading in the variant's note, or to a note of its own", async () => {
  const d = await build();
  new Linker("C", [
    { path: "C/compendium/items/1-weapon-xdmg", alias: "+1 Weapon", source: "xdmg" },
    { path: "C/compendium/items/1-plate-armor-xdmg", alias: "+1 Plate Armor", source: "xdmg" },
  ]).attach(d);
  const link = (name: string) => d.items.find((i) => i.name === name)!.link;
  assert.equal(link("+1 Longsword"), "C/compendium/items/1-weapon-xdmg#+1 Longsword");
  assert.equal(link("+1 Plate Armor"), "C/compendium/items/1-plate-armor-xdmg");
  assert.equal(link("Mithral Plate Armor"), null);
});

test("an equipped variant is an attack, with the proficiency of its base item", async () => {
  const d = await build();
  const r = new E.Rules(d);
  const s = E.newCharacter();
  s.proficiencies.weapons = "Longswords";
  const add = (name: string) => s.inventory.push({ id: d.items.find((i) => i.name === name)!.id, name, qty: 1, weight: 3, equipped: true, attuned: false, notes: "" });
  add("Longsword"); add("+1 Longsword"); add("Longsword of Warning");
  const [plain, magic, warning] = E.attacks(r, s);
  assert.equal(magic.toHit! - plain.toHit!, 1);
  assert.equal(warning.toHit, plain.toHit);
  assert.doesNotMatch(warning.notes, /not proficient/);
});
