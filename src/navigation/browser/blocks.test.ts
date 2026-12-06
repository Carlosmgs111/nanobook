import { describe, expect, it } from "vitest";
import {
  createBlockRegistry,
  createComponentBlocksExtension,
  createMarkdownEngine,
} from "../../rendering/shared";
import { NavigationBlocksModule, indexListBlock } from ".";

function engine() {
  const blocks = createBlockRegistry();
  NavigationBlocksModule.create(blocks);
  return createMarkdownEngine([createComponentBlocksExtension(blocks)]);
}

describe("index-list block", () => {
  it("registers the IndexList component as a block of navigation", () => {
    const blocks = createBlockRegistry();
    NavigationBlocksModule.create(blocks);
    expect(blocks.find("index-list")?.component).toBe(
      "/src/navigation/browser/components/IndexList/IndexList.astro",
    );
  });

  it("accepts an empty fence and places the list where the document declares it", async () => {
    const html = await engine().render("Antes de la lista.\n\n```index-list\n```\n\nDespués de la lista.");
    const before = html.indexOf("Antes de la lista.");
    const block = html.indexOf(`data-component="${indexListBlock.name}"`);
    const after = html.indexOf("Después de la lista.");
    expect(before).toBeGreaterThanOrEqual(0);
    expect(block).toBeGreaterThan(before);
    expect(after).toBeGreaterThan(block);
    expect(html).toContain('data-props="{}"');
  });

  it("rejects props: the list takes nothing from the document", () => {
    expect(indexListBlock.props.safeParse({ path: "otro" }).success).toBe(false);
  });
});
