import { describe, expect, it } from "vitest";
import { createLayoutContributionRegistry, type LayoutContributionDefinition } from "./LayoutContributionRegistry";

const control: LayoutContributionDefinition = {
  name: "color-mode",
  slot: "view-control",
  component: "/src/theme/browser/ui/components/ColorModeToggle.astro",
  label: "Modo de color",
};
const script: LayoutContributionDefinition = {
  name: "theme-scripts",
  slot: "page-script",
  component: "/src/theme/browser/ui/components/ThemeClientScripts.astro",
};

describe("LayoutContributionRegistry", () => {
  it("returns the contributions of each slot in registration order", () => {
    const registry = createLayoutContributionRegistry();
    registry.register([control, script]);
    expect(registry.forSlot("view-control")).toEqual([control]);
    expect(registry.forSlot("page-script")).toEqual([script]);
  });

  it("rejects an invalid contribution and registers none of the batch", () => {
    const registry = createLayoutContributionRegistry();
    expect(() => registry.register([control, { ...script, name: "Bad Name" }])).toThrow(/Nombre de aporte inválido/);
    expect(() => registry.register([control, { ...script, component: "/src/theme/x.astro" }])).toThrow(/debe vivir en/);
    expect(() => registry.register([{ ...control, label: undefined }])).toThrow(/necesita un label/);
    expect(() => registry.register([{ ...control, slot: "nope" as never }])).toThrow(/Espacio de layout desconocido/);
    expect(registry.forSlot("view-control")).toEqual([]);
  });

  it("rejects duplicate names", () => {
    const registry = createLayoutContributionRegistry();
    registry.register([control]);
    expect(() => registry.register([control])).toThrow(/duplicado/);
  });
});
