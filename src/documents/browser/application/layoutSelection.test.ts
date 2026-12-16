import { describe, expect, it } from "vitest";
import { applyLayoutSelection, selectedPieces } from "./layoutSelection";

const catalog = [
  { name: "left-side", label: "Lateral", cardinality: "one" as const, pieces: [{ name: "navigation", label: "Navegación" }, { name: "toc", label: "TOC" }] },
  { name: "footer", label: "Pie", cardinality: "many" as const, pieces: [{ name: "a", label: "A" }, { name: "b", label: "B" }] },
];

describe("selectedPieces", () => {
  it("lists the offered pieces of a region in order, ignoring the ones the catalog does not offer", () => {
    const layout = { footer: [{ b: { x: 1 } }, "ghost", "a"] };

    expect(selectedPieces(layout, catalog[1])).toEqual(["b", "a"]);
    expect(selectedPieces(undefined, catalog[0])).toEqual([]);
  });
});

describe("applyLayoutSelection", () => {
  it("sets, changes and clears regions of the catalog", () => {
    const layout = { "left-side": ["navigation"], footer: ["a"] };

    const next = applyLayoutSelection(layout, catalog, { "left-side": ["toc"], footer: [] });

    expect(next).toEqual({ "left-side": ["toc"] });
  });

  it("keeps the props of a piece that stays and appends the pieces the catalog does not offer", () => {
    const layout = { footer: [{ a: { text: "hola" } }, "ghost"], overlay: ["protection"] };

    const next = applyLayoutSelection(layout, catalog, { footer: ["b", "a"] });

    expect(next).toEqual({ footer: ["b", { a: { text: "hola" } }, "ghost"], overlay: ["protection"] });
  });

  it("does not mutate the previous layout and ignores pieces outside the catalog", () => {
    const layout = { footer: ["a"] };

    const next = applyLayoutSelection(layout, catalog, { footer: ["a", "intruder"] });

    expect(next).toEqual({ footer: ["a"] });
    expect(layout).toEqual({ footer: ["a"] });
  });
});
