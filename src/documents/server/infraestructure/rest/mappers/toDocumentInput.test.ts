import { describe, expect, it } from "vitest";
import { toDocumentInput } from "./toDocumentInput";

const request = { path: "intro", title: "T", description: "d", content: "# T" };

describe("toDocumentInput", () => {
  it("forwards the layout when the request brings one", () => {
    expect(toDocumentInput("doc-1", { ...request, layout: { "left-side": "navigation" } }).layout).toEqual({
      "left-side": "navigation",
    });
  });

  it("leaves it out when the request does not bring one, so an update keeps the stored one", () => {
    expect("layout" in toDocumentInput("doc-1", request)).toBe(false);
  });
});
