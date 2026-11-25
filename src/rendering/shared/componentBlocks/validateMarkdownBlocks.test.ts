import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { ComponentBlockDefinition } from "./ComponentBlockDefinition";
import { validateMarkdownBlocks } from "./validateMarkdownBlocks";

const chart: ComponentBlockDefinition = {
  name: "demo-chart",
  component: "/src/demo/Chart.astro",
  props: z.object({
    title: z.string(),
    series: z.array(z.object({ values: z.array(z.number()) })).optional(),
  }),
};
const sheet: ComponentBlockDefinition = {
  name: "spreadsheet",
  component: "/src/demo/Sheet.astro",
  props: z.object({ title: z.string() }),
};
const validate = (markdown: string) => validateMarkdownBlocks(markdown, [chart, sheet]);

function fence(lang: string, body: string): string {
  return `\`\`\`${lang}\n${body}\n\`\`\``;
}

describe("validateMarkdownBlocks", () => {
  it("accepts a valid block and documents without blocks", () => {
    expect(validate(fence("demo-chart", "title: Ventas"))).toEqual([]);
    expect(validate("# Solo texto")).toEqual([]);
  });

  it("reports the line, block and field path of an invalid block", () => {
    const issues = validate(`# Nota\n\ntexto\n\n${fence("demo-chart", "title: Ventas\nseries:\n  - values: [1, x]")}`);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ block: "demo-chart", line: 5, path: "series[0].values[1]" });
  });

  it("reports every problem of a block, with an empty path when it affects the whole block", () => {
    const issues = validate(fence("spreadsheet", "[]"));

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ block: "spreadsheet", path: "" });
  });

  it("reports invalid YAML", () => {
    const [issue] = validate(fence("demo-chart", ": : ["));

    expect(issue).toMatchObject({ block: "demo-chart", path: "", message: "El contenido debe ser un documento YAML válido." });
  });

  it("flags a misspelled name that shares the first segment with a registered block", () => {
    const [issue] = validate(fence("demo-chartt", "title: x"));

    expect(issue.block).toBe("demo-chartt");
    expect(issue.message).toContain("demo-chart");
    expect(issue.message).toContain("spreadsheet");
  });

  it("flags a name within two edits of a registered block, so any extension is covered", () => {
    expect(validate(fence("spreadsheett", "title: x"))).toHaveLength(1);
    expect(validate(fence("spredsheet", "title: x"))).toHaveLength(1);
  });

  it("ignores ordinary code fences, even short or similar-looking ones", () => {
    for (const lang of ["ts", "yaml", "demo", "sheet", "priceless"]) {
      expect(validate(fence(lang, "x: 1")), lang).toEqual([]);
    }
  });

  it("finds blocks nested in lists and quotes", () => {
    const nested = `- punto\n\n  ${fence("demo-chart", ": : [").replaceAll("\n", "\n  ")}\n`;

    expect(validate(nested)).toHaveLength(1);
  });
});
