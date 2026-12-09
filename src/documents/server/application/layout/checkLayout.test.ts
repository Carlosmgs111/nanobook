import { describe, expect, it } from "vitest";
import { InvalidDocumentLayoutError } from "../../domain/errors";
import { checkLayout } from "./checkLayout";

describe("checkLayout", () => {
  it("returns the declaration in the author's form when it is well formed and valid", () => {
    const result = checkLayout({ "left-side": "navigation" }, () => []);

    expect(result.getValue()).toEqual({ "left-side": ["navigation"] });
  });

  it("fails on a malformed declaration without asking the validator", () => {
    let asked = false;
    const result = checkLayout("navigation", () => ((asked = true), []));

    expect(result.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    expect(asked).toBe(false);
  });

  it("fails with the validator's issues", () => {
    const result = checkLayout({ "left-side": "ghost" }, (placements) =>
      placements.map(({ region, name }) => ({ region, name, message: "no existe" })),
    );

    expect((result.getError() as InvalidDocumentLayoutError).issues).toEqual([
      { region: "left-side", name: "ghost", message: "no existe" },
    ]);
  });
});
