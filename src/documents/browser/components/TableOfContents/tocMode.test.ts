import { describe, expect, it } from "vitest";
import { normalizeTocMode } from "./tocMode";

describe("normalizeTocMode", () => {
  it("accepts only compact and falls back to standard", () => {
    expect(normalizeTocMode("compact")).toBe("compact");
    expect(normalizeTocMode("standard")).toBe("standard");
    expect(normalizeTocMode("mini")).toBe("standard");
    expect(normalizeTocMode(undefined)).toBe("standard");
  });
});
