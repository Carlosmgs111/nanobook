import { describe, expect, it } from "vitest";
import { createLayoutRegions } from ".";

const sidebar = "/src/navigation/browser/components/SidebarNav/SidebarNav.astro";

describe("LayoutRegions", () => {
  it("leaves every region empty until a module registers its pieces", () => {
    const regions = createLayoutRegions();
    expect(regions.componentsFor("left-side")).toEqual([]);
    expect(regions.componentsFor("header-bottom")).toEqual([]);
  });

  it("keeps the registration order within a region", () => {
    const regions = createLayoutRegions();
    const other = "/src/other/browser/components/Extra/Extra.astro";
    regions.register([
      { region: "left-side", component: sidebar },
      { region: "left-side", component: other },
    ]);
    expect(regions.componentsFor("left-side")).toEqual([sidebar, other]);
    expect(regions.componentsFor("header-bottom")).toEqual([]);
  });

  it("rejects unknown regions, duplicates and components outside the loadable path", () => {
    const regions = createLayoutRegions();
    regions.register([{ region: "left-side", component: sidebar }]);
    expect(() => regions.register([{ region: "left-side", component: sidebar }])).toThrow(/duplicada/);
    expect(() => regions.register([{ region: "footer" as never, component: sidebar }])).toThrow(/desconocida/);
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
      { region: "right-side", component: "/src/a/browser/components/A/A.astro" },
      { region: "right-side", component: "/src/b/browser/components/B/B.astro", label: "En esta página" },
    ]);
    expect(regions.labelFor("right-side")).toBe("En esta página");
  });
});
