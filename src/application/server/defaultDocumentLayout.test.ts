import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "../../layouts/pieces";
import { DEFAULT_DOCUMENT_LAYOUT, defaultDocumentLayout } from "./defaultDocumentLayout";

describe("defaultDocumentLayout", () => {
  it("is breadcrumb, navigation and table of contents", () => {
    expect(DEFAULT_DOCUMENT_LAYOUT).toEqual({
      "header-bottom": ["breadcrumb"],
      "left-side": ["navigation"],
      "right-side": ["toc"],
    });
  });

  it("keeps only the pieces of the composed modules", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([
      { name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", regions: ["right-side"], props: z.object({}) },
    ]);

    expect(defaultDocumentLayout(registry)).toEqual({ "right-side": ["toc"] });
  });
});
