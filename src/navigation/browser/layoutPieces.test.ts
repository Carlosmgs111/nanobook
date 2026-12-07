import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLayoutRegions } from "../../layouts/regions";
import { NavigationLayoutModule } from ".";

describe("navigation layout pieces", () => {
  it("fills the layout regions only when the module is composed, and leaves the drawer to the layout", () => {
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

  it("registers components that exist, take only the page context and do not open or close the drawer", () => {
    const regions = createLayoutRegions();
    NavigationLayoutModule.create(regions);
    for (const region of ["header-bottom", "left-side"] as const) {
      for (const component of regions.componentsFor(region)) {
        const path = component.slice(1);
        expect(existsSync(path), path).toBe(true);
        const source = readFileSync(path, "utf8");
        expect(source, path).toContain("context?: DocumentPageContext;");
        expect(source, path).toContain("resolveNavigation(Astro.request, context)");
        expect(source, path).not.toContain("Astro.params");
        expect(source, path).not.toMatch(/backdrop|isHidden|is-hidden/);
      }
    }
  });
});
