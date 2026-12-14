import { describe, expect, it } from "vitest";

import { OfficialThemeCatalog } from "../../shared/OfficialThemeCatalog";
import { Theme } from "../domain/Theme";
import { InMemoryThemeRepository } from "../infraestructure/repository/InMemoryThemeRepository";
import { ResolveTheme } from "./ResolveTheme";

describe("ResolveTheme", () => {
  it("resolves the default theme when no theme is selected", async () => {
    const result = await new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository()).execute(undefined);

    expect(result).toMatchObject({ key: "official:default", baseId: "default" });
    expect(result.lightVariables["--theme-light-page-bg"]).toBe("#f1f1ee");
    expect(Object.keys(result.lightVariables)).toEqual(
      Object.keys(result.darkVariables).map((key) => key.replace("--theme-dark-", "--theme-light-")),
    );
  });

  it.each(["classic", "nanobook", "monocromo"])("reads the retired official id %s as the default theme", async (id) => {
    const result = await new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository()).execute({ kind: "official", id });

    expect(result.key).toBe("official:default");
  });

  it("falls back to the default theme for an unknown official id", async () => {
    const result = await new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository()).execute({
      kind: "official",
      id: "missing",
    });

    expect(result.key).toBe("official:default");
    expect(result.baseId).toBe("default");
  });

  it("overlays validated custom tokens on the selected official base", async () => {
    const custom = Theme.create({
      id: "custom-1", ownerId: "owner-1", name: "Editorial", baseThemeId: "nanobook",
      tokens: {
        light: { accent: "#3159d8" }, dark: { accent: "#8ca7ff" },
        typography: { family: "editorial-serif" }, shape: { radius: "soft" },
        layout: { density: "relaxed" }, decoration: { pattern: "none" },
      },
    }).getValue();
    const result = await new ResolveTheme(
      new OfficialThemeCatalog(), new InMemoryThemeRepository([custom]),
    ).execute({ kind: "custom", id: "custom-1" });

    expect(result.key).toBe("custom:custom-1");
    expect(result.baseId).toBe("default");
    expect(result.lightVariables["--theme-light-accent"]).toBe("#3159d8");
    expect(result.darkVariables["--theme-dark-accent"]).toBe("#8ca7ff");
    expect(result.lightVariables["--theme-light-font-heading"]).toContain("Georgia");
    expect(result.lightVariables["--theme-light-panel-radius"]).toBe("5px");
  });

  it("resolves extended palette and typography roles in both modes", async () => {
    const custom = Theme.create({
      id: "extended", ownerId: "owner-1", name: "Extended", baseThemeId: "classic",
      tokens: {
        light: { borderSubtle: "#ddddee", accentText: "#ffffff", statusError: "#aa2222" },
        dark: { statusSuccess: "#22cc99" },
        typography: { heading: "editorial-serif", code: "system-sans", scale: "large" },
      },
    }).getValue();
    const result = await new ResolveTheme(
      new OfficialThemeCatalog(), new InMemoryThemeRepository([custom]),
    ).execute({ kind: "custom", id: "extended" });

    expect(result.lightVariables["--theme-light-border-subtle"]).toBe("#ddddee");
    expect(result.lightVariables["--theme-light-accent-text"]).toBe("#ffffff");
    expect(result.lightVariables["--theme-light-status-error"]).toBe("#aa2222");
    expect(result.darkVariables["--theme-dark-status-success"]).toBe("#22cc99");
    expect(result.lightVariables["--theme-light-font-heading"]).toContain("Georgia");
    expect(result.darkVariables["--theme-dark-font-code"]).toContain("system-ui");
    expect(result.darkVariables["--theme-dark-font-scale"]).toBe("1.125rem");
    expect(result.lightVariables["--theme-light-font-body"]).toBe("system-ui, sans-serif");
  });

  it("migrates persisted page patterns into the global primitive", async () => {
    const legacy = Theme.create({
      id: "legacy-hatch", ownerId: "owner-1", name: "Legacy hatch", baseThemeId: "nanobook",
      tokens: { decoration: { pagePattern: "grid" } },
    }).getValue();
    const resolved = await new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository([legacy]))
      .execute({ kind: "custom", id: "legacy-hatch" });

    expect(resolved.lightVariables["--theme-light-decoration-pattern-image"]).toContain("color-mix(in srgb, var(--theme-text) var(--theme-decoration-pattern-contrast), transparent)");
  });

  it("resolves global pattern primitives for all potential consumers", async () => {
    const custom = Theme.create({
      id: "global-pattern", ownerId: "owner-1", name: "Global pattern", baseThemeId: "classic",
      tokens: { decoration: { pattern: "grid", patternScale: "fine", patternContrast: "strong" } },
    }).getValue();
    const result = await new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository([custom]))
      .execute({ kind: "custom", id: "global-pattern" });

    expect(result.lightVariables["--theme-light-decoration-pattern-image"]).toContain("color-mix(in srgb, var(--theme-text) var(--theme-decoration-pattern-contrast), transparent)");
    expect(result.darkVariables["--theme-dark-decoration-pattern-step"]).toBe("12px");
    expect(result.lightVariables["--theme-light-decoration-pattern-contrast"]).toBe("14%");
  });

  it("falls back to the complete default theme when a custom theme is missing", async () => {
    const result = await new ResolveTheme(
      new OfficialThemeCatalog(), new InMemoryThemeRepository(),
    ).execute({ kind: "custom", id: "missing" });
    expect(result.key).toBe("official:default");
    expect(result.lightVariables["--theme-light-page-bg"]).toBe("#f1f1ee");
    expect(Object.keys(result.lightVariables)).toHaveLength(Object.keys(result.darkVariables).length);
  });

  it("inherits new color roles and derives dependent roles from a custom accent", async () => {
    const custom = Theme.create({
      id: "roles", ownerId: "owner-1", name: "Roles", baseThemeId: "nanobook",
      tokens: { light: { accent: "#3159d8", link: "#2144bb" }, dark: { focusRing: "#ffcc00" } },
    }).getValue();
    const resolver = new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository([custom]));
    const result = await resolver.execute({ kind: "custom", id: "roles" });

    expect(result.lightVariables["--theme-light-link"]).toBe("#2144bb");
    expect(result.lightVariables["--theme-light-focus-ring"]).toBe("#3159d8");
    expect(result.lightVariables["--theme-light-selection-bg"]).toBe("#3159d8");
    expect(result.lightVariables["--theme-light-selection-text"]).toBe("#ffffff");
    expect(result.lightVariables["--theme-light-surface-raised"]).toContain("color-mix");
    expect(result.darkVariables["--theme-dark-focus-ring"]).toBe("#ffcc00");
    expect(result.darkVariables["--theme-dark-link"]).toBe("#f0f0ec");
  });


  it("passes the chosen Markdown variants to the applied theme and ignores the default ones", async () => {
    const custom = Theme.create({
      id: "variants", ownerId: "owner-1", name: "Variants", baseThemeId: "default",
      tokens: { markdown: { quote: "blueprint", table: "default" } },
    }).getValue();
    const resolver = new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository([custom]));

    expect((await resolver.execute({ kind: "custom", id: "variants" })).markdown).toEqual({ quote: "blueprint" });
    expect((await resolver.execute({ kind: "official", id: "default" })).markdown).toEqual({});
  });

  it("the blueprint official theme selects the blueprint variant of the units it restyles", async () => {
    const resolver = new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository());
    const blueprint = await resolver.execute({ kind: "official", id: "blueprint" });

    expect(blueprint.key).toBe("official:blueprint");
    expect(blueprint.markdown).toMatchObject({ quote: "blueprint", heading: "blueprint", table: "blueprint" });
    expect(blueprint.lightVariables["--theme-light-panel-radius"]).toBe("0px");
    expect(blueprint.lightVariables["--theme-light-md-text"]).toBeDefined();
  });

  it("blueprint-signal extends blueprint: inherits its variants and shape, and adds the signal", async () => {
    const resolver = new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository());
    const simple = await resolver.execute({ kind: "official", id: "blueprint" });
    const signal = await resolver.execute({ kind: "official", id: "blueprint-signal" });

    expect(signal.markdown).toEqual(simple.markdown);
    expect(signal.lightVariables["--theme-light-panel-radius"]).toBe("0px");
    expect(signal.lightVariables["--theme-light-page-bg"]).toBe(simple.lightVariables["--theme-light-page-bg"]);
    expect(simple.lightVariables["--theme-light-md-signal"]).toBe("var(--theme-accent)");
    expect(signal.lightVariables["--theme-light-md-signal"]).toMatch(/^#/);
    expect(signal.darkVariables["--theme-dark-md-signal"]).toMatch(/^#/);
  });

  it("a custom theme based on an official one inherits its Markdown variants and can override them", async () => {
    const custom = Theme.create({
      id: "on-blueprint", ownerId: "owner-1", name: "Mine", baseThemeId: "blueprint",
      tokens: { markdown: { table: "default" } },
    }).getValue();
    const resolved = await new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository([custom]))
      .execute({ kind: "custom", id: "on-blueprint" });

    expect(custom.getBaseThemeId()).toBe("blueprint");
    expect(resolved.markdown).toMatchObject({ quote: "blueprint", heading: "blueprint" });
    expect(resolved.markdown).not.toHaveProperty("table");
  });
});
