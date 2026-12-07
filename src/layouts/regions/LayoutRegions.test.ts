import { describe, expect, it } from "vitest";
import { createLayoutRegions } from ".";

const sidebar = "/src/navigation/browser/components/SidebarNav/SidebarNav.astro";

describe("LayoutRegions", () => {
  it("leaves every region empty until a module registers its pieces", () => {
    const regions = createLayoutRegions();
    expect(regions.componentsFor("sidebar")).toEqual([]);
    expect(regions.componentsFor("header-start")).toEqual([]);
  });

  it("keeps the registration order within a region", () => {
    const regions = createLayoutRegions();
    const other = "/src/other/browser/components/Extra/Extra.astro";
    regions.register([
      { region: "sidebar", component: sidebar },
      { region: "sidebar", component: other },
    ]);
    expect(regions.componentsFor("sidebar")).toEqual([sidebar, other]);
    expect(regions.componentsFor("header-bottom")).toEqual([]);
  });

  it("rejects unknown regions, duplicates and components outside the loadable path", () => {
    const regions = createLayoutRegions();
    regions.register([{ region: "sidebar", component: sidebar }]);
    expect(() => regions.register([{ region: "sidebar", component: sidebar }])).toThrow(/duplicada/);
    expect(() => regions.register([{ region: "footer" as never, component: sidebar }])).toThrow(/desconocida/);
    expect(() =>
      regions.register([{ region: "sidebar", component: "/src/navigation/browser/ui/Sidebar.astro" }]),
    ).toThrow(/components/);
  });
});
