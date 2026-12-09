import { describe, expect, it } from "vitest";
import { Document } from "./Document";
import { FrontmatterParser } from "../infraestructure/parse/FrontmatterParser";

describe("Document", () => {
  it("protects its serialized metadata from caller mutation", () => {
    const createdAt = new Date("2026-11-22T00:00:00.000Z");
    const document = Document.create(
      "guides/cache",
      {
        id: "guide-cache",
        title: "Cache guide",
        description: "How the cache works",
        createdAt,
        updatedAt: createdAt,
        position: 2,
        tags: ["cache"],
      },
      "# Cache",
    ).getValue();

    const metadata = document.getMetadata();
    metadata.title = "Mutated title";
    metadata.position = 99;
    metadata.tags?.push("mutated");

    const entry = document.parse();
    entry.metadata.title = "Serialized mutation";
    entry.metadata.position = 100;
    entry.metadata.tags?.push("serialized-mutation");

    expect(document.parse()).toMatchObject({
      title: "Cache guide",
      position: 2,
      metadata: { title: "Cache guide", position: 2, tags: ["cache"] },
    });
  });

  const withLayout = (layout?: Record<string, unknown>) =>
    Document.create(
      "guides/cache",
      {
        id: "guide-cache",
        title: "Cache guide",
        description: "d",
        createdAt: new Date("2026-11-22T00:00:00.000Z"),
        updatedAt: new Date("2026-11-22T00:00:00.000Z"),
        secured: true,
        ...(layout ? { layout: layout as never } : {}),
      },
      "# Cache",
    ).getValue();

  it("exposes its layout as placements and an empty one when it declares none", () => {
    expect(withLayout({ "left-side": ["navigation"] }).getLayout().placements()).toEqual([
      { region: "left-side", name: "navigation", props: {} },
    ]);
    expect(withLayout().getLayout().placements()).toEqual([]);
  });

  it("keeps the layout when redacted, moved or protected", () => {
    const document = withLayout({ "left-side": ["navigation"] });
    const expected = { "left-side": ["navigation"] };

    expect(document.redacted().getMetadata().layout).toEqual(expected);
    expect(document.moveTo("other").getValue().getMetadata().layout).toEqual(expected);
    expect(document.withSecured(false, new Date()).getValue().getMetadata().layout).toEqual(expected);
  });

  it("writes the layout into a regenerated frontmatter that reads back the same", () => {
    const document = withLayout({ "right-side": [{ toc: { depth: 3 } }] });

    const reread = FrontmatterParser.parseFrontmatter(`${document.getRawFrontmatter()}# Cache`).data;

    expect(reread.layout).toEqual({ "right-side": [{ toc: { depth: 3 } }] });
    expect(withLayout().getRawFrontmatter()).not.toContain("layout");
  });
});
