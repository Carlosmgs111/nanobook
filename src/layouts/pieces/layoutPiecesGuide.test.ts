import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { layoutPiecesGuide } from "./layoutPiecesGuide";

describe("layoutPiecesGuide", () => {
  it("lists each registered piece with its regions and props", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([
      { name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", regions: ["left-side", "right-side"], props: z.object({}).strict(), label: "En esta página" },
    ]);

    const guide = layoutPiecesGuide(registry);

    expect(guide.topic).toBe("layout");
    expect(guide.content).toContain("`toc`");
    expect(guide.content).toContain("left-side, right-side");
    expect(guide.content).toContain("sin props");
  });
});
