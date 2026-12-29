// Class features of the 2024 rules whose options are class features themselves (Divine Order, Primal
// Order, Blessed Strikes, Elemental Fury): the choice, and what Divine and Primal Order's options give.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildCompendium } from "../src/data/build.ts";
import * as E from "../src/rules/engine.ts";
import { FILES } from "./fixtures/fivetools.ts";
import { ROOT } from "./helpers.ts";

const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "srd-5.2.1.json"), "utf8")) as E.Compendium;
const r = new E.Rules(data, E.PROFILE_2024);
const id = (name: string) => data.classes.find((c) => c.name === name)!.id;
const DIVINE = E.featureKey(id("Cleric"), "Divine Order"), PRIMAL = E.featureKey(id("Druid"), "Primal Order");
function character(classes: [string, number][], choices: Record<string, string[]> = {}, wis = 16) {
  const s = E.newCharacter("A");
  s.ruleset = "5e-2024";
  s.abilities.method = "manual";
  s.abilities.base = { str: 14, dex: 10, con: 10, int: 10, wis, cha: 10 };
  s.classes = classes.map(([name, level]) => ({ id: id(name), subclass: null, level, hpRolls: [], skills: [] }));
  s.choices = choices;
  const sword = data.items.find((i) => i.name === "Longsword")!;
  s.inventory = [{ id: sword.id, name: sword.name, qty: 1, weight: null, equipped: true, attuned: false, notes: "" }];
  return s;
}
const cleric = (pick?: string, wis?: number) => E.derive(r, character([["Cleric", 1]], pick ? { [DIVINE]: [pick] } : {}, wis));

test("the SRD has the options of the four features, from their levels", () => {
  const of = (name: string) => data.classes.find((c) => c.name === name)!.choices!.map((c) => [c.name, c.counts.indexOf(1) + 1, c.options!.map((o) => o.name)]);
  assert.deepEqual(of("Cleric"), [["Divine Order", 1, ["Protector", "Thaumaturge"]], ["Blessed Strikes", 7, ["Divine Strike", "Potent Spellcasting"]]]);
  assert.deepEqual(of("Druid"), [["Primal Order", 1, ["Magician", "Warden"]], ["Elemental Fury", 7, ["Potent Spellcasting", "Primal Strike"]]]);
});

test("the importer reads options that are class features, of the SRD only when asked", async () => {
  const feature = (name: string, entries: unknown[], srd52 = true) => ({ name, source: "XPHB", srd52, className: "Cleric", classSource: "XPHB", level: 1, entries });
  const files: Record<string, unknown> = {
    ...FILES,
    "class/index.json": { x: "class-x.json" },
    "class/class-x.json": {
      class: [{ name: "Cleric", source: "XPHB", edition: "one", srd52: true, hd: { faces: 8 }, proficiency: ["wis"], classFeatures: ["Divine Order|Cleric|XPHB|1"] }],
      classFeature: [
        feature("Divine Order", ["Choose.", { type: "entries", entries: [{ type: "options", count: 1, entries: [
          { type: "refClassFeature", classFeature: "Protector|Cleric|XPHB|1|XPHB" }, { type: "refClassFeature", classFeature: "Other|Cleric|XPHB|1" }, { type: "refClassFeature", classFeature: "Missing|Cleric|XPHB|1" }] }] }]),
        feature("Protector", ["Trained."]), feature("Other", ["Text."], false),
      ],
      subclass: [], subclassFeature: [],
    },
  };
  const names = async (srdOnly: boolean) => (await buildCompendium({ read: async (p: string) => structuredClone(files[p]), edition: "2024", srdOnly })).classes[0].choices!.map((c) => [c.feature, c.options!.map((o) => o.name)]);
  assert.deepEqual(await names(false), [["Divine Order", ["Protector", "Other"]]]);
  assert.deepEqual(await names(true), [["Divine Order", ["Protector"]]]);
});

test("Divine Order is asked for until it is picked, and changes nothing before", () => {
  const d = cleric();
  assert.ok(d.pending.includes("Choose a Divine Order for Cleric"));
  assert.equal(d.casters[0].cantrips, 3);
  assert.equal(d.skills.arcana, 0);
  assert.match(d.attacks[0].notes, /not proficient/);
  assert.ok(!cleric("protector|xphb").pending.some((p) => p.includes("Divine Order")));
});

test("Protector gives martial weapons and heavy armor", () => {
  const d = cleric("protector|xphb");
  assert.deepEqual([d.options.weapons, d.options.armor], [["martial"], ["heavy"]]);
  assert.equal(d.attacks[0].toHit, 2 + 2);
  assert.ok(!d.attacks[0].notes.includes("not proficient"));
  assert.equal(d.casters[0].cantrips, 3);
  assert.equal(d.skills.arcana, 0);
});

test("Thaumaturge gives a cantrip and the Wisdom modifier, at least +1, to Arcana and Religion", () => {
  const d = cleric("thaumaturge|xphb");
  assert.equal(d.casters[0].cantrips, 4);
  assert.ok(d.pending.includes("Cleric: choose 4 more cantrip(s)"));
  assert.deepEqual([d.skills.arcana, d.skills.religion, d.skills.history, d.skills.nature], [3, 3, 0, 0]);
  assert.match(d.attacks[0].notes, /not proficient/);
  assert.equal(cleric("thaumaturge|xphb", 8).skills.arcana, 1);
  const s = character([["Cleric", 1]], { [DIVINE]: ["thaumaturge|xphb"] });
  s.skills.arcana = 1;
  assert.equal(E.derive(r, s).skills.arcana, 3 + 2, "with proficiency");
  assert.equal(E.skillBonus(r, s, "arcana"), 5, "worked out on its own");
});

test("Primal Order: a multiclass's extra cantrip is of its class, and both bonuses add up", () => {
  const d = E.derive(r, character([["Cleric", 1], ["Druid", 1]], { [DIVINE]: ["thaumaturge|xphb"], [PRIMAL]: ["magician|xphb"] }));
  assert.deepEqual(d.casters.map((c) => [c.name, c.cantrips]), [["Cleric", 4], ["Druid", 3]]);
  assert.deepEqual([d.skills.arcana, d.skills.religion, d.skills.nature], [6, 3, 3]);
  const warden = E.derive(r, character([["Druid", 1]], { [PRIMAL]: ["warden|xphb"] }));
  assert.deepEqual([warden.options.weapons, warden.options.armor], [["martial"], ["medium"]]);
});
