import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLayoutRegions } from "../../layouts/regions";
import { DocumentsLayoutModule } from "./layoutPieces";

describe("documents layout pieces", () => {
  it("places the table of contents on the right side", () => {
    const regions = createLayoutRegions();
    DocumentsLayoutModule.create(regions);

    const [toc] = regions.componentsFor("right-side");
    expect(toc).toBe("/src/documents/browser/components/TableOfContents/TableOfContents.astro");
    expect(existsSync(toc.slice(1))).toBe(true);
  });
});
