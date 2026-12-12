import { describe, expect, it } from "vitest";
import { normalizeSidebarMode } from "./sidebarMode";

describe("normalizeSidebarMode", () => {
  it("accepts only collapsed and falls back to expanded", () => {
    expect(normalizeSidebarMode("collapsed")).toBe("collapsed");
    expect(normalizeSidebarMode("expanded")).toBe("expanded");
    expect(normalizeSidebarMode("narrow")).toBe("expanded");
    expect(normalizeSidebarMode(undefined)).toBe("expanded");
  });
});
