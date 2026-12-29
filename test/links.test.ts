import { test } from "node:test";
import assert from "node:assert/strict";
import { Linker } from "../src/data/links.ts";

test("a link in a table row has its bar escaped, so it stays in its cell", () => {
  const l = new Linker("C", [{ path: "C/compendium/spells/bless", alias: "Bless", source: "phb" }]);
  const t = "⟦spells|Bless|PHB|Bless⟧", link = "[[C/compendium/spells/bless|Bless]]", inTable = "[[C/compendium/spells/bless\\|Bless]]";
  assert.equal(l.text(`Cast ${t}.\n\n| Level | Spells |\n|---|---|\n| 3 | ${t}, ${t} |\n\nOr ${t}`),
    `Cast ${link}.\n\n| Level | Spells |\n|---|---|\n| 3 | ${inTable}, ${inTable} |\n\nOr ${link}`);
  assert.equal(l.text(`> | 3 | ${t} |`), `> | 3 | ${inTable} |`);
  assert.equal(new Linker(null, []).text(`| 3 | ${t} |`), "| 3 | Bless |");
});

test("rules notes are linked where they are: next to the compendium folder, or in it", () => {
  const spell = { path: "C/compendium/spells/bless", alias: "Bless", source: "phb" };
  assert.equal(new Linker("C", [spell]).rule("skills", "Arcana"), "C/rules/skills#Arcana");
  const l = new Linker("C", [spell, { path: "C/compendium/rules/skills", alias: "Skills", source: "xphb" }]);
  assert.equal(l.rule("skills", "Arcana"), "C/compendium/rules/skills#Arcana");
  assert.equal(l.rule("senses", "Darkvision"), "C/rules/senses#Darkvision");
});
