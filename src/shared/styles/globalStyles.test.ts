import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("global stylesheet", () => {
  it("only imports Tailwind, the theme contract and the shared foundations, never a module's own stylesheet", () => {
    const imports = [...readFileSync("src/shared/styles/global.css", "utf8").matchAll(/@import\s+["']([^"']+)["']/g)]
      .map((match) => match[1]);
    const allowed = [
      "../../theme/browser/ui/styles/layers.css",
      "tailwindcss",
      "../../theme/browser/ui/styles/contract.css",
      "./base.css",
      "./utilities.css",
      "../../theme/browser/ui/styles/markdown-contract.css",
      "../../theme/themes/default/prose.css",
      "../../theme/themes/default/markdown.css",
      "../../rendering/browser/styles/structure.css",
      "./components/hatch.css",
    ];
    expect(imports.filter((path) => !allowed.includes(path))).toEqual([]);
  });

  it.each([
    ["src/spreadsheets/browser/components/Spreadsheet/Spreadsheet.astro", "../../ui/styles/spreadsheets.css"],
    ["src/spreadsheets/browser/components/SpreadsheetTotals/SpreadsheetTotals.astro", "../../ui/styles/spreadsheets.css"],
    ["src/rendering/browser/ui/RenderedDocument.astro", "../styles/component-blocks.css"],
    ["src/rendering/browser/ui/ComponentBlockStyles.astro", "../styles/component-blocks.css"],
  ])("%s loads its own stylesheet", (component, stylesheet) => {
    expect(readFileSync(component, "utf8")).toContain(`import "${stylesheet}";`);
  });

  it("the preview page, which injects rendered HTML without RenderedDocument, loads the block marker styles", () => {
    const preview = readFileSync("src/documents/browser/ui/pages/PreviewPage.astro", "utf8");
    expect(preview).toContain("<ComponentBlockStyles />");
  });
});
