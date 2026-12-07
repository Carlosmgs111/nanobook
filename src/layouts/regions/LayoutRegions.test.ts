import { describe, expect, it } from "vitest";
import { LAYOUT_REGION_CARDINALITY, createLayoutRegions } from ".";

const sidebar = "/src/navigation/browser/components/SidebarNav/SidebarNav.astro";
const breadcrumb = "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro";
const other = "/src/other/browser/components/Extra/Extra.astro";

describe("LayoutRegions", () => {
  it("leaves every region empty until a module registers its pieces", () => {
    const regions = createLayoutRegions();
    expect(regions.componentsFor("left-side")).toEqual([]);
    expect(regions.componentsFor("header-bottom")).toEqual([]);
  });

  it("keeps the registration order within a region that admits several pieces", () => {
    const regions = createLayoutRegions();
    regions.register([
      { region: "header-bottom", component: breadcrumb },
      { region: "header-bottom", component: other },
    ]);
    expect(regions.componentsFor("header-bottom")).toEqual([breadcrumb, other]);
    expect(regions.componentsFor("left-side")).toEqual([]);
  });

  it("admits a single piece per side panel: a second one would share the panel", () => {
    expect(LAYOUT_REGION_CARDINALITY).toEqual({
      "header-bottom": "many",
      "left-side": "one",
      "right-side": "one",
      footer: "many",
      background: "one",
    });
    const regions = createLayoutRegions();
    regions.register([{ region: "left-side", component: sidebar }]);

    expect(() => regions.register([{ region: "left-side", component: other }])).toThrow(/una sola pieza/);
    expect(regions.componentsFor("left-side")).toEqual([sidebar]);
    // El otro lateral es independiente.
    regions.register([{ region: "right-side", component: other }]);
    expect(regions.componentsFor("right-side")).toEqual([other]);
  });

  it("rejects unknown regions, duplicates and components outside the loadable path", () => {
    const regions = createLayoutRegions();
    regions.register([{ region: "header-bottom", component: breadcrumb }]);
    expect(() => regions.register([{ region: "header-bottom", component: breadcrumb }])).toThrow(/duplicada/);
    expect(() => regions.register([{ region: "aside" as never, component: sidebar }])).toThrow(/desconocida/);
    expect(() =>
      regions.register([{ region: "left-side", component: "/src/navigation/browser/ui/Sidebar.astro" }]),
    ).toThrow(/components/);
  });
});

describe("LayoutRegions labels", () => {
  it("names a region after the first piece that gives a label", () => {
    const regions = createLayoutRegions();
    expect(regions.labelFor("right-side")).toBeUndefined();
    regions.register([
      { region: "header-bottom", component: "/src/a/browser/components/A/A.astro" },
      { region: "header-bottom", component: "/src/b/browser/components/B/B.astro", label: "Contexto" },
      { region: "right-side", component: other, label: "En esta página" },
    ]);
    expect(regions.labelFor("header-bottom")).toBe("Contexto");
    expect(regions.labelFor("right-side")).toBe("En esta página");
  });
});
