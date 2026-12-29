// The "Inventory sorting" settings page: the groups the inventory's Sort button uses, in order, and the
// player's own item types.
import { Notice, Setting } from "obsidian";
import type CharacterSheetPlugin from "../main";
import { OTHER_GROUP, inventoryGroups, isBuiltIn, withNewType, type InventoryGroup } from "../rules/inventory-sort";
import { ConfirmModal } from "./widgets";

const INTRO = "The order the Sort button of the inventory puts items in. An item goes in the first group it fits, and each group is sorted by name, without numbers: a +1 Longsword is under L. The type of an item comes from the rules data; the tag button of its row changes it.";
const NEW_TYPE = "A type of your own, such as Potions or Quest items. You choose which items have it.";
const ABOUT: Record<string, string> = {
  equipped: "Items marked as equipped, in the order of the other groups.",
  weapon: "Weapons, magic ones included.",
  armor: "Armor and shields, magic ones included.",
  magic: "Items with a rarity, or that require attunement.",
  other: "Items in no other group.",
};

export class InventoryGroupsView {
  private newName = "";
  constructor(private plugin: CharacterSheetPlugin) {}

  draw(el: HTMLElement) {
    el.empty();
    const groups = inventoryGroups(this.plugin.settings.inventoryGroups);
    el.createEl("p", { cls: "setting-item-description", text: INTRO });
    groups.forEach((g, i) => this.row(el, groups, g, i));

    const add = async () => {
      const name = this.newName.trim();
      if (!name) return;
      if (groups.some((g) => g.name.toLowerCase() === name.toLowerCase())) { new Notice(`There is already a group named ${name}.`); return; }
      this.newName = "";
      await this.save(withNewType(groups, name));
    };
    new Setting(el).setName("New type").setDesc(NEW_TYPE)
      .addText((t) => {
        t.setPlaceholder("Name").setValue(this.newName).onChange((v) => { this.newName = v; });
        t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } });
      })
      .addButton((b) => b.setButtonText("Add type").setCta().onClick(add));
  }

  private row(el: HTMLElement, groups: InventoryGroup[], g: InventoryGroup, i: number) {
    const setting = new Setting(el);
    if (isBuiltIn(g.id)) setting.setName(g.name).setDesc(ABOUT[g.id]);
    else setting.setName(g.name).setDesc("Your own type.").addText((t) => {
      t.setValue(g.name);
      t.inputEl.setAttribute("aria-label", "Name");
      t.inputEl.addEventListener("change", () => {
        const name = t.getValue().trim();
        if (name && groups.some((x) => x !== g && x.name.toLowerCase() === name.toLowerCase())) new Notice(`There is already a group named ${name}.`);
        else if (name) { void this.save(groups.map((x) => (x === g ? { ...x, name } : x))); return; }
        t.setValue(g.name);
      });
    });
    const move = (to: number) => { const next = groups.filter((x) => x !== g); next.splice(to, 0, g); return this.save(next); };
    setting.addExtraButton((b) => b.setIcon("arrow-up").setTooltip("Move up").setDisabled(i === 0).onClick(() => { if (i > 0) void move(i - 1); }));
    setting.addExtraButton((b) => b.setIcon("arrow-down").setTooltip("Move down").setDisabled(i === groups.length - 1).onClick(() => { if (i < groups.length - 1) void move(i + 1); }));
    if (!isBuiltIn(g.id)) setting.addExtraButton((b) => b.setIcon("trash-2").setTooltip("Delete").onClick(() => this.remove(groups, g)));
    else if (g.id !== OTHER_GROUP) setting.addToggle((t) => t.setTooltip("Use this group").setValue(!g.off).onChange((on) => this.save(groups.map((x) => (x === g ? { id: g.id, name: g.name, ...(on ? {} : { off: true }) } : x)))));
  }

  private remove(groups: InventoryGroup[], g: InventoryGroup) {
    new ConfirmModal(this.plugin.app, `Delete ${g.name}?`, "Items with this type go back to the type they have from the rules data, and the plugin forgets which items to give it to.", "Delete", async () => {
      const { settings } = this.plugin;
      settings.itemTypes = Object.fromEntries(Object.entries(settings.itemTypes).filter(([, type]) => type !== g.id));
      await this.save(groups.filter((x) => x !== g));
    }).open();
  }

  private async save(groups: InventoryGroup[]) {
    this.plugin.settings.inventoryGroups = groups;
    await this.plugin.saveData(this.plugin.settings);
    // the rows show the type of their item
    this.plugin.refreshSheets();
    this.redraw();
  }
  /** set by the page that shows it */
  redraw: () => void = () => {};
}
