import { describe, expect, it } from "vitest";
import { CompileTheme } from "./CompileTheme";

describe("CompileTheme", () => {
  it("installs both palettes in one deterministic stylesheet", () => {
    const installation = new CompileTheme().execute({
      key: "custom:theme-1",
      baseId: "default",
      lightVariables: {
        "--theme-light-accent": "#111111",
        "--theme-light-page-bg": "#ffffff",
      },
      darkVariables: {
        "--theme-dark-accent": "#eeeeee",
        "--theme-dark-page-bg": "#000000",
      },
      markdown: { quote: "blueprint" },
    });

    expect(installation.cssText).toBe(
      ":root[data-theme-key]{--theme-dark-accent:#eeeeee;--theme-dark-page-bg:#000000;--theme-light-accent:#111111;--theme-light-page-bg:#ffffff;}",
    );
    expect(installation.cssText).not.toContain("style=");
    expect(installation.variables["--theme-light-accent"]).toBe("#111111");
    expect(installation.markdown).toEqual({ quote: "blueprint" });
    expect(installation.attributes).toEqual({ "data-md-quote": "blueprint" });
  });
});
