import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLayoutRegions } from "../../layouts/regions";
import { NavigationLayoutModule } from ".";

describe("navigation layout pieces", () => {
  it("fills the layout regions only when the module is composed", () => {
    const regions = createLayoutRegions();
    expect(regions.componentsFor("sidebar")).toEqual([]);

    NavigationLayoutModule.create(regions);

    expect(regions.componentsFor("header-start")).toEqual([
      "/src/navigation/browser/components/SidebarNav/OpenSidebar.astro",
    ]);
    expect(regions.componentsFor("header-bottom")).toEqual([
      "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro",
    ]);
    expect(regions.componentsFor("sidebar")).toEqual([
      "/src/navigation/browser/components/SidebarNav/SidebarNav.astro",
    ]);
  });

  it("registers components that exist and take no props from the layout", () => {
    const regions = createLayoutRegions();
    NavigationLayoutModule.create(regions);
    for (const region of ["header-start", "header-bottom", "sidebar"] as const) {
      for (const component of regions.componentsFor(region)) {
        const path = component.slice(1);
        expect(existsSync(path), path).toBe(true);
        expect(readFileSync(path, "utf8"), path).not.toContain("Astro.props");
      }
    }
  });
});
