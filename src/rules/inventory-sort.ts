// Sorting the inventory: the groups items are sorted into (in the settings' order), the group an item
// belongs to, and the order of the names in a group.
import { CUSTOM_SOURCE } from "../custom/format.ts";
import type { InventoryEntry, ItemData } from "./engine.ts";

/** A group of the inventory's order. `off`: not used for sorting (built-in groups only: a type of the player's own is deleted instead). */
export interface InventoryGroup { id: string; name: string; off?: boolean }
/** Everything that is in no other group. It is always used, so every item has a place. */
export const OTHER_GROUP = "other";
/** A state, not a type: an equipped item is in it whatever its type is. */
export const EQUIPPED_GROUP = "equipped";
export const BUILT_IN_GROUPS: readonly InventoryGroup[] = [
  { id: EQUIPPED_GROUP, name: "Equipped" }, { id: "weapon", name: "Weapons" }, { id: "armor", name: "Armor" },
  { id: "magic", name: "Magic items" }, { id: OTHER_GROUP, name: "Everything else" },
];
export const isBuiltIn = (id: string) => BUILT_IN_GROUPS.some((g) => g.id === id);

/** The groups as saved in the settings, made whole: each once, with its built-in name, and the built-in ones that are missing. */
export function inventoryGroups(saved: unknown): InventoryGroup[] {
  const out: InventoryGroup[] = [];
  for (const g of (Array.isArray(saved) ? saved : []) as (Partial<InventoryGroup> | null)[]) {
    if (typeof g?.id !== "string" || !g.id || out.some((x) => x.id === g.id)) continue;
    const own = BUILT_IN_GROUPS.find((b) => b.id === g.id);
    if (own) out.push({ ...own, ...(g.off && g.id !== OTHER_GROUP ? { off: true } : {}) });
    else out.push({ id: g.id, name: typeof g.name === "string" && g.name.trim() ? g.name : g.id });
  }
  for (const b of BUILT_IN_GROUPS) if (!out.some((g) => g.id === b.id)) out.push({ ...b });
  return out;
}
/** The groups with a new type of the player's own, before "Everything else". Its id comes from its name and stays when it is renamed. */
export function withNewType(groups: InventoryGroup[], name: string): InventoryGroup[] {
  const slug = name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "type";
  let id = slug;
  for (let n = 2; isBuiltIn(id) || groups.some((g) => g.id === id); n++) id = `${slug}-${n}`;
  const at = groups.findIndex((g) => g.id === OTHER_GROUP);
  return [...groups.slice(0, at), { id, name: name.trim() }, ...groups.slice(at)];
}
/** The types an item can be given: the groups in use, except Equipped. */
export const itemTypes = (groups: InventoryGroup[]) => groups.filter((g) => !g.off && g.id !== EQUIPPED_GROUP);

/** The data marks mundane gear as magic too, so its rarity tells; an item of the player's own says it itself. */
const isMagic = (it: ItemData) => (it.source === CUSTOM_SOURCE ? it.magic : it.attunement || (!!it.rarity && it.rarity !== "unknown"));
/** The type an item has from the rules data, with nothing chosen: the first group in use it fits. */
export function automaticType(it: ItemData | null | undefined, groups: InventoryGroup[]): string {
  const fits = (id: string) => !!it && (id === "magic" ? isMagic(it) : (id === "weapon" || id === "armor") && it.kind === id);
  return itemTypes(groups).find((g) => fits(g.id))?.id ?? OTHER_GROUP;
}
/** The type chosen for an item, or null when none is (or its type was deleted or turned off). */
export const chosenType = (inv: InventoryEntry, groups: InventoryGroup[]) => itemTypes(groups).find((g) => g.id === inv.type)?.id ?? null;

/** What a name sorts by: the text of its links, without numbers and signs ("+1 Longsword" is "Longsword"), and its first number to order equal names. */
function sortName(name: string): { text: string; number: number } {
  const shown = name.replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_m, target: string, alias?: string) => alias || target.split("#")[0].split("/").pop() || target)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const words = (s: string) => s.replace(/[^\p{L}\p{N}']+/gu, " ").trim();
  // a name that is only a number sorts by it
  return { text: words(shown.replace(/\d+/g, " ")) || words(shown), number: Number(/\d+/.exec(shown)?.[0] ?? 0) };
}

/** The inventory in the order of the groups, by name in each; the equipped items are in the order of their types' groups first. `itemOf` gives an entry's rules data. */
export function sortInventory(inventory: InventoryEntry[], groups: InventoryGroup[], itemOf: (inv: InventoryEntry) => ItemData | null | undefined): InventoryEntry[] {
  const order = groups.filter((g) => !g.off).map((g) => g.id);
  const rows = inventory.map((inv) => {
    const type = chosenType(inv, groups) ?? automaticType(itemOf(inv), groups);
    const own = order.indexOf(type), equipped = inv.equipped ? order.indexOf(EQUIPPED_GROUP) : -1;
    return { inv, group: equipped < 0 ? own : Math.min(own, equipped), own, name: sortName(inv.name || itemOf(inv)?.name || "") };
  });
  const sorted = rows.sort((a, b) => a.group - b.group || a.own - b.own
    // an item with no name yet is last in its group
    || Number(!a.name.text) - Number(!b.name.text)
    || a.name.text.localeCompare(b.name.text, undefined, { sensitivity: "base" })
    || a.name.number - b.name.number).map((x) => x.inv);
  // the armor class uses the first body armor and the first shield equipped: with several, they keep their order among themselves
  for (const shield of [false, true]) {
    const worn = (inv: InventoryEntry) => { const it = itemOf(inv); return inv.equipped && it?.kind === "armor" && (it.armorType === "shield") === shield; };
    const before = inventory.filter(worn);
    let n = 0;
    sorted.forEach((inv, i) => { if (worn(inv)) sorted[i] = before[n++]; });
  }
  return sorted;
}
