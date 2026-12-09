import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry, type LayoutPieceDefinition } from "./LayoutPieceRegistry";

const piece = (overrides: Partial<LayoutPieceDefinition> = {}): LayoutPieceDefinition => ({
  name: "toc",
  component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro",
  regions: ["right-side"],
  props: z.object({}).strict(),
  ...overrides,
});

describe("createLayoutPieceRegistry", () => {
  it("finds registered pieces by name, in registration order", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([piece(), piece({ name: "navigation", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro" })]);

    expect(registry.find("toc")?.regions).toEqual(["right-side"]);
    expect(registry.pieces.map((definition) => definition.name)).toEqual(["toc", "navigation"]);
    expect(registry.find("missing")).toBeUndefined();
  });

  it.each([
    ["an invalid name", piece({ name: "Toc!" }), /Nombre de pieza inválido/],
    ["a component outside a module's components", piece({ component: "/src/layouts/Layout.astro" }), /debe vivir en/],
    ["an unknown region", piece({ regions: ["sidebar" as never] }), /Región de layout desconocida/],
    ["no regions", piece({ regions: [] }), /al menos una región/],
  ])("refuses %s", (_case, definition, message) => {
    expect(() => createLayoutPieceRegistry().register([definition])).toThrow(message);
  });

  it("refuses a piece whose props declare the reserved context key", () => {
    const definition = piece({ props: z.object({ context: z.string() }) });

    expect(() => createLayoutPieceRegistry().register([definition])).toThrow(/prop reservado "context"/);
  });

  it("refuses a duplicate name and then registers none of the batch", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([piece()]);

    expect(() =>
      registry.register([piece({ name: "breadcrumb", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro" }), piece()]),
    ).toThrow(/Pieza duplicada "toc"/);
    expect(registry.find("breadcrumb")).toBeUndefined();
  });
});
