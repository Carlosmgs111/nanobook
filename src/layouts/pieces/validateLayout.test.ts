import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { isLayoutRegion } from "./regions";
import { validateLayout } from "./validateLayout";

function registry() {
  const pieces = createLayoutPieceRegistry();
  pieces.register([
    { name: "breadcrumb", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro", regions: ["header-bottom"], props: z.object({}).strict() },
    { name: "navigation", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro", regions: ["left-side", "right-side"], props: z.object({}).strict(), label: "Navegación" },
    { name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", regions: ["right-side"], props: z.object({ depth: z.number().int().optional() }).strict() },
  ]);
  return pieces;
}

describe("validateLayout", () => {
  it("places valid pieces with their component, parsed props and label", () => {
    const { pieces, issues } = validateLayout(registry(), [
      { region: "left-side", name: "navigation", props: {} },
      { region: "right-side", name: "toc", props: { depth: 2 } },
    ]);

    expect(issues).toEqual([]);
    expect(pieces).toEqual([
      { region: "left-side", name: "navigation", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro", props: {}, label: "Navegación" },
      { region: "right-side", name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", props: { depth: 2 }, label: undefined },
    ]);
  });

  it("reports each kind of problem and skips those pieces", () => {
    const { pieces, issues } = validateLayout(registry(), [
      { region: "sidebar", name: "navigation", props: {} },
      { region: "left-side", name: "ghost", props: {} },
      { region: "left-side", name: "breadcrumb", props: {} },
      { region: "right-side", name: "toc", props: { depth: "two" } },
      { region: "left-side", name: "navigation", props: {} },
      { region: "left-side", name: "navigation", props: {} },
    ]);

    expect(issues.map((issue) => issue.kind)).toEqual([
      "unknown-region",
      "unknown-piece",
      "region-not-allowed",
      "invalid-props",
      "cardinality-exceeded",
    ]);
    expect(pieces.map((piece) => `${piece.region}:${piece.name}`)).toEqual(["left-side:navigation"]);
  });

  it("allows several pieces in a region that admits many", () => {
    const pieces = createLayoutPieceRegistry();
    pieces.register([
      { name: "a", component: "/src/x/browser/components/A/A.astro", regions: ["footer"], props: z.object({}) },
      { name: "b", component: "/src/x/browser/components/B/B.astro", regions: ["footer"], props: z.object({}) },
    ]);

    const result = validateLayout(pieces, [
      { region: "footer", name: "a", props: {} },
      { region: "footer", name: "b", props: {} },
    ]);

    expect(result.issues).toEqual([]);
    expect(result.pieces).toHaveLength(2);
  });
});

describe("overlay region", () => {
  it("is declared and admits several pieces", () => {
    expect(isLayoutRegion("overlay")).toBe(true);
    const pieces = createLayoutPieceRegistry();
    pieces.register([
      { name: "a", component: "/src/x/browser/components/A/A.astro", regions: ["overlay"], props: z.object({}) },
      { name: "b", component: "/src/x/browser/components/B/B.astro", regions: ["overlay"], props: z.object({}) },
    ]);

    const result = validateLayout(pieces, [
      { region: "overlay", name: "a", props: {} },
      { region: "overlay", name: "b", props: {} },
    ]);

    expect(result.issues).toEqual([]);
    expect(result.pieces).toHaveLength(2);
  });
});

describe("isLayoutRegion", () => {
  it("recognizes only declared regions, not inherited object keys", () => {
    expect(isLayoutRegion("left-side")).toBe(true);
    for (const name of ["__proto__", "toString", ""]) expect(isLayoutRegion(name)).toBe(false);
  });
});
