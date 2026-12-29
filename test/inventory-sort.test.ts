// The inventory's Sort button: groups in the settings' order, names without numbers, chosen types.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/rules/engine.ts";
import { automaticType, chosenType, inventoryGroups, itemTypes, sortInventory, withNewType, type InventoryGroup } from "../src/rules/inventory-sort.ts";

const item = (id: string, o: Partial<E.ItemData> = {}) => ({ id, name: id, source: "X", kind: "gear", armorType: null, magic: true, rarity: null, attunement: false, ...o }) as E.ItemData;
const ITEMS = [
  item("Longsword", { kind: "weapon" }), item("+1 Longsword", { kind: "weapon", rarity: "uncommon" }), item("Dagger", { kind: "weapon" }),
  item("Chain Mail", { kind: "armor", armorType: "heavy" }), item("Plate Armor", { kind: "armor", armorType: "heavy" }), item("Shield", { kind: "armor", armorType: "shield" }),
  item("Potion of Healing", { rarity: "common" }), item("Bedroll"), item("Torch"), item("Barking Box", { rarity: "unknown" }),
  item("Own Charm", { source: "Custom" }), item("Own Rope", { source: "Custom", magic: false }),
];
const itemOf = (inv: E.InventoryEntry) => ITEMS.find((x) => x.id === inv.id) ?? null;
const inv = (name: string, o: Partial<E.InventoryEntry> = {}): E.InventoryEntry => ({ id: ITEMS.some((x) => x.id === name) ? name : null, name, qty: 1, weight: null, equipped: false, attuned: false, notes: "", ...o });
const DEFAULT = inventoryGroups([]);
const names = (list: E.InventoryEntry[], groups: InventoryGroup[] = DEFAULT) => sortInventory(list, groups, itemOf).map((x) => x.name);

test("equipped items, weapons, armor, magic items, then the rest, by name", () => {
  assert.deepEqual(names([inv("Torch"), inv("Potion of Healing"), inv("Bedroll"), inv("Shield"), inv("+1 Longsword"), inv("Dagger"), inv("Chain Mail", { equipped: true }), inv("Longsword"), inv("Barking Box")]),
    ["Chain Mail", "Dagger", "Longsword", "+1 Longsword", "Shield", "Potion of Healing", "Barking Box", "Bedroll", "Torch"]);
});

test("equipped items follow the order of the other groups", () => {
  const on = { equipped: true };
  const list = [inv("Chain Mail", on), inv("Torch", on), inv("Dagger"), inv("Potion of Healing", on), inv("Longsword", on), inv("Shield", on), inv("+1 Longsword", on)];
  assert.deepEqual(names(list), ["Longsword", "+1 Longsword", "Chain Mail", "Shield", "Potion of Healing", "Torch", "Dagger"]);
  assert.deepEqual(names(list, inventoryGroups([{ id: "equipped" }, { id: "armor" }, { id: "weapon" }])), ["Chain Mail", "Shield", "Longsword", "+1 Longsword", "Potion of Healing", "Torch", "Dagger"]);
  // a group above Equipped keeps its items, equipped or not
  assert.deepEqual(names([inv("Chain Mail", on), inv("Longsword", on), inv("Dagger")], inventoryGroups([{ id: "weapon" }, { id: "equipped" }])), ["Dagger", "Longsword", "Chain Mail"]);
});

test("names sort without numbers, links by their text, and unnamed items last", () => {
  assert.deepEqual(names([inv(""), inv("Rope, 50 ft."), inv("[[1-weapon#+1 Longsword|Longsword +1]]"), inv("+2 mace"), inv("[[Items/Lantern]]"), inv("éclair"), inv("20 Arrows"), inv("[Net](https://x.y)")]),
    ["20 Arrows", "éclair", "[[Items/Lantern]]", "[[1-weapon#+1 Longsword|Longsword +1]]", "+2 mace", "[Net](https://x.y)", "Rope, 50 ft.", ""]);
});

test("the order and the groups in use are the player's", () => {
  const list = [inv("Dagger", { equipped: true }), inv("Potion of Healing"), inv("+1 Longsword"), inv("Bedroll")];
  assert.deepEqual(names(list, inventoryGroups([{ id: "magic" }, { id: "other" }, { id: "weapon" }, { id: "equipped", off: true }])), ["+1 Longsword", "Potion of Healing", "Bedroll", "Dagger"]);
  // with its group off, an item goes in the next one it fits
  assert.equal(automaticType(ITEMS[1], inventoryGroups([{ id: "weapon", off: true }])), "magic");
  assert.equal(automaticType(ITEMS[0], inventoryGroups([{ id: "weapon", off: true }])), "other");
});

test("a chosen type wins over the automatic one, until it is deleted", () => {
  const groups = withNewType(DEFAULT, " Potions ");
  assert.deepEqual(groups.map((g) => g.id), ["equipped", "weapon", "armor", "magic", "potions", "other"]);
  const list = [inv("Potion of Healing", { type: "potions" }), inv("Homemade brew", { type: "potions" }), inv("Own Charm"), inv("Own Rope"), inv("Shield", { type: "potions", equipped: true })];
  assert.deepEqual(names(list, groups), ["Shield", "Own Charm", "Homemade brew", "Potion of Healing", "Own Rope"]);
  assert.equal(chosenType(list[0], DEFAULT), null);
  assert.deepEqual(names(list), ["Shield", "Own Charm", "Potion of Healing", "Homemade brew", "Own Rope"]);
});

test("types get ids of their own, and Equipped is not a type", () => {
  const groups = withNewType(withNewType(withNewType(DEFAULT, "Weapon"), "Weapon!"), "魔法");
  assert.deepEqual(groups.filter((g) => !DEFAULT.some((d) => d.id === g.id)).map((g) => g.id), ["weapon-2", "weapon-3", "魔法"]);
  assert.ok(!itemTypes(groups).some((g) => g.id === "equipped"));
});

test("damaged settings still give every group once", () => {
  const groups = inventoryGroups([null, { id: "magic" }, { id: "magic" }, { name: "x" }, { id: "other", off: true }, { id: "potions" }]);
  assert.deepEqual(groups.map((g) => g.id), ["magic", "other", "potions", "equipped", "weapon", "armor"]);
  assert.ok(!groups[1].off);
  assert.deepEqual(inventoryGroups("x"), DEFAULT);
});

test("sorting keeps the armor class, every item, and the chosen types through a save", () => {
  const s = E.newCharacter();
  s.inventory = [inv("Plate Armor", { equipped: true }), inv("Torch", { type: "magic" }), inv("Chain Mail", { equipped: true }), inv("Bedroll")];
  const before = structuredClone(s.inventory), sorted = sortInventory(s.inventory, DEFAULT, itemOf);
  assert.deepEqual(sorted.map((x) => x.name), ["Plate Armor", "Chain Mail", "Torch", "Bedroll"]);
  assert.deepEqual(s.inventory, before, "the given list is not changed");
  assert.deepEqual(sortInventory(sorted, DEFAULT, itemOf), sorted, "sorting again changes nothing");
  s.inventory = sorted;
  assert.deepEqual(E.normalize(E.savedState(s)).inventory, sorted);
});
