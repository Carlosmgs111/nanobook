import { describe, expect, it } from "vitest";
import { formatBlockIssues, joinNotes } from "./blockNotes";

describe("joinNotes", () => {
  it("keeps only the notes that exist, separated by a blank line", () => {
    expect(joinNotes("uno", undefined, "dos")).toBe("uno\n\ndos");
  });

  it("returns nothing when there is no note", () => {
    expect(joinNotes()).toBeUndefined();
    expect(joinNotes(undefined, undefined)).toBeUndefined();
  });
});

describe("formatBlockIssues", () => {
  it("returns nothing when every block is valid", () => {
    expect(formatBlockIssues([])).toBeUndefined();
  });

  it("lists each problem with its line, block and field, and says how to fix it", () => {
    const text = formatBlockIssues([
      { block: "financial-chart", line: 12, path: "series[0].values", message: "Falta un valor." },
      { block: "price-chart", line: 30, path: "", message: "YAML inválido." },
    ]);

    expect(text).toContain("el documento se guardó");
    expect(text).toContain("2 problema(s)");
    expect(text).toContain("- línea 12 · financial-chart · series[0].values: Falta un valor.");
    expect(text).toContain("- línea 30 · price-chart: YAML inválido.");
    expect(text).toContain("update_document");
  });
});
