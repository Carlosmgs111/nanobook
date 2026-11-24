import { describe, expect, it, vi } from "vitest";
import { RegisterGuides } from "./RegisterGuides";

describe("RegisterGuides", () => {
  it("hands each guide to the registrar", () => {
    const registrar = { define: vi.fn() };
    const guide = { topic: "documents", summary: "s", content: "# Guía" };

    new RegisterGuides(registrar).register(guide);

    expect(registrar.define).toHaveBeenCalledWith(guide);
  });
});
