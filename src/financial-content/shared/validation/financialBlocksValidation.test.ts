import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createBlockRegistry, validateMarkdownBlocks } from "../../../rendering/shared";
import { FinancialContentModule } from "../../browser";
import { financialGuideExamples } from "../guide/financialAuthoringGuide";

const blockRegistry = createBlockRegistry();
FinancialContentModule.create(blockRegistry);

/** El validador es el de `rendering`; aquí se comprueba con los esquemas reales de los bloques financieros. */
const validate = (markdown: string) => validateMarkdownBlocks(markdown, blockRegistry.blocks);

function fence(lang: string, body: string): string {
  return `\`\`\`${lang}\n${body}\n\`\`\``;
}

describe("validation of the financial blocks", () => {
  it("accepts every template in the authoring guides", () => {
    for (const [name, body] of Object.entries(financialGuideExamples)) {
      expect(validate(fence(name, body)), name).toEqual([]);
    }
  });

  it("accepts the full demonstration note", () => {
    const note = readFileSync(new URL("../test/fixtures/alphabet-analysis.md", import.meta.url), "utf8");
    expect(validate(note)).toEqual([]);
  });

  it("reports the line, block and field of an invalid financial block", () => {
    const body = financialGuideExamples["financial-chart"].replace("[80, null, 105]", "[80, 105]");
    const issues = validate(`# Nota\n\ntexto\n\n${fence("financial-chart", body)}`);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ block: "financial-chart", line: 5 });
    expect(issues[0].path).toContain("series");
    expect(issues[0].message).toMatch(/valor por cada etiqueta/);
  });

  it("reports a unit mismatch with the percent convention intact", () => {
    const body = financialGuideExamples["financial-metrics"].replace("unit: percent", "unit: currency");
    const [issue] = validate(fence("financial-metrics", body));

    expect(issue.block).toBe("financial-metrics");
    expect(issue.message).toMatch(/moneda/i);
  });

  it("rejects unsorted or repeated dates in a price chart, which would fail when mounting", () => {
    const unsorted = [
      "series:",
      "  type: line",
      "  data:",
      "    - { time: 2026-01-06, value: 1 }",
      "    - { time: 2026-01-05, value: 2 }",
    ].join("\n");
    const repeated = unsorted.replace("2026-01-05", "2026-01-06");

    for (const body of [unsorted, repeated]) {
      const [issue] = validate(fence("price-chart", body));
      expect(issue).toMatchObject({ block: "price-chart", line: 1 });
      expect(issue.path).toBe("series.data");
      expect(issue.message).toMatch(/ascendente/);
    }
  });

  it("flags a misspelled financial block name, which would otherwise publish silently as code", () => {
    const [issue] = validate(fence("financial-chartt", "chart: line"));

    expect(issue.block).toBe("financial-chartt");
    expect(issue.message).toContain("financial-chart");
    expect(issue.message).toContain("price-chart");
  });
});
