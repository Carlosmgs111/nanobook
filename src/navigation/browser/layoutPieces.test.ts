import { describe, expect, it } from "vitest";
import { createLayoutRegions } from "../../layouts/regions";
import { NavigationLayoutModule } from ".";

describe("navigation layout pieces", () => {
  it("fills the layout regions only when the module is composed", () => {
    const regions = createLayoutRegions();
    expect(regions.componentsFor("left-side")).toEqual([]);

    NavigationLayoutModule.create(regions);

    expect(regions.componentsFor("header-bottom")).toEqual([
      "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro",
    ]);
    expect(regions.componentsFor("left-side")).toEqual([
      "/src/navigation/browser/components/SidebarNav/SidebarNav.astro",
    ]);
  });
});
