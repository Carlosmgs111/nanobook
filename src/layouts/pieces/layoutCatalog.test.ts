import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { layoutCatalog } from "./layoutCatalog";

const component = "/src/demo/browser/components/Demo/Demo.astro";

describe("layoutCatalog", () => {
  it("offers visible pieces whose props can be empty, grouped by region", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([
      { name: "nav", component, regions: ["left-side", "right-side"], props: z.object({}).strict(), label: "Navegación" },
      { name: "crumbs", component, regions: ["header-bottom"], props: z.object({}).strict() },
      { name: "needs-props", component, regions: ["footer"], props: z.object({ text: z.string() }) },
      { name: "dialog", component, regions: ["overlay"], props: z.object({}).strict(), hidden: true },
    ]);

    expect(layoutCatalog(registry)).toEqual([
      { name: "header-bottom", label: "Bajo la cabecera", cardinality: "many", pieces: [{ name: "crumbs", label: "crumbs" }] },
      { name: "left-side", label: "Lateral izquierdo", cardinality: "one", pieces: [{ name: "nav", label: "Navegación" }] },
      { name: "right-side", label: "Lateral derecho", cardinality: "one", pieces: [{ name: "nav", label: "Navegación" }] },
    ]);
  });
});
