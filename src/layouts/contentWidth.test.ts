import { describe, expect, it } from "vitest";
import { normalizeContentWidth } from "./contentWidth";

describe("normalizeContentWidth", () => {
  it("accepts only full and falls back to constrained", () => {
    expect(normalizeContentWidth("full")).toBe("full");
    expect(normalizeContentWidth("constrained")).toBe("constrained");
    expect(normalizeContentWidth("wide")).toBe("constrained");
    expect(normalizeContentWidth(undefined)).toBe("constrained");
  });
});
