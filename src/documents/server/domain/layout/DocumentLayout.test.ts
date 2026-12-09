import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { InvalidDocumentLayoutError } from "../errors";
import { DocumentLayout } from "./DocumentLayout";

describe("DocumentLayout", () => {
  it("accepts a bare name, a single-entry map with props and lists mixing both", () => {
    const layout = DocumentLayout.parse({
      "header-bottom": ["breadcrumb"],
      "left-side": "navigation",
      "right-side": { toc: { depth: 3 } },
      footer: ["credits", { links: { columns: 2 } }],
    }).getValue();

    expect(layout.placements()).toEqual([
      { region: "header-bottom", name: "breadcrumb", props: {} },
      { region: "left-side", name: "navigation", props: {} },
      { region: "right-side", name: "toc", props: { depth: 3 } },
      { region: "footer", name: "credits", props: {} },
      { region: "footer", name: "links", props: { columns: 2 } },
    ]);
  });

  it("writes back the author's form, always as lists", () => {
    const layout = DocumentLayout.parse({ "left-side": "navigation", "right-side": { toc: { depth: 3 } } }).getValue();

    expect(layout.toDeclaration()).toEqual({ "left-side": ["navigation"], "right-side": [{ toc: { depth: 3 } }] });
    expect(DocumentLayout.parse(layout.toDeclaration()).getValue().placements()).toEqual(layout.placements());
  });

  it("treats a missing declaration and an empty map as an empty layout", () => {
    expect(DocumentLayout.parse(undefined).getValue().placements()).toEqual([]);
    expect(DocumentLayout.parse({}).getValue().toDeclaration()).toEqual({});
    expect(DocumentLayout.parse({ "left-side": [] }).getValue().placements()).toEqual([]);
  });

  it("rejects malformed declarations naming the region", () => {
    const notAMap = DocumentLayout.parse(["navigation"]);
    const badEntries = DocumentLayout.parse({
      "left-side": [42],
      "right-side": { toc: {}, extra: {} },
      footer: { links: "two" },
      "header-bottom": [""],
    });

    expect(notAMap.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    expect(badEntries.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    expect((badEntries.getError() as InvalidDocumentLayoutError).issues.map((issue) => issue.region)).toEqual([
      "left-side",
      "right-side",
      "footer",
      "header-bottom",
    ]);
  });

  it("renders the frontmatter block from the declaration", () => {
    const yaml = DocumentLayout.parse({ "left-side": "navigation" }).getValue().toFrontmatterYaml();

    expect(yaml).toBe("layout:\n  left-side:\n    - navigation\n");
    expect(DocumentLayout.parse({}).getValue().toFrontmatterYaml()).toBe("layout: {}\n");
  });

  it("does not share props with the caller", () => {
    const props = { depth: 3 };
    const layout = DocumentLayout.parse({ "right-side": { toc: props } }).getValue();
    props.depth = 9;

    expect(layout.placements()[0].props).toEqual({ depth: 3 });
  });

  it("treats a region with a null value as empty", () => {
    const layout = DocumentLayout.parse({ "left-side": null }).getValue();

    expect(layout.placements()).toEqual([]);
    expect(layout.toDeclaration()).toEqual({ "left-side": [] });
  });

  it("round-trips a region named __proto__ without touching the prototype", () => {
    const layout = DocumentLayout.parse(JSON.parse('{"__proto__":["nav"]}')).getValue();
    const declaration = layout.toDeclaration();

    expect(Object.prototype.hasOwnProperty.call(declaration, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(declaration)).toBe(Object.prototype);

    const reread = DocumentLayout.parse(parseYaml(layout.toFrontmatterYaml()).layout).getValue();
    expect(reread.placements()).toEqual(layout.placements());
    expect(reread.placements()).toEqual([{ region: "__proto__", name: "nav", props: {} }]);
  });
});
