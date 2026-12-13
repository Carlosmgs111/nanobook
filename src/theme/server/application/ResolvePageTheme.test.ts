import { describe, expect, it } from "vitest";

import { OfficialThemeCatalog } from "../../shared/OfficialThemeCatalog";
import { InMemoryThemeRepository } from "../infraestructure/repository/InMemoryThemeRepository";
import { CompileTheme } from "./CompileTheme";
import { ResolvePageTheme } from "./ResolvePageTheme";
import { ResolveTheme } from "./ResolveTheme";

const create = () => {
  const resolveTheme = new ResolveTheme(new OfficialThemeCatalog(), new InMemoryThemeRepository());
  return { useCase: new ResolvePageTheme(resolveTheme, new CompileTheme()) };
};

describe("ResolvePageTheme", () => {
  it("uses the default theme and the light mode when the page brings nothing", async () => {
    const page = await create().useCase.execute();

    expect(page.theme.key).toBe("official:default");
    expect(page.colorModePreference).toBe("light");
  });

  it("uses the official theme indicated when the route supplies none", async () => {
    const page = await create().useCase.execute({ officialId: "default" });

    expect(page.theme.key).toBe("official:default");
    expect(page.installation.key).toBe("official:default");
    expect(page.installation.cssText).toContain(":root[data-theme-key]");
  });

  it("prefers the theme the route supplies over the official one", async () => {
    const page = await create().useCase.execute({ supplied: { kind: "official", id: "default" }, officialId: "default" });

    expect(page.theme.key).toBe("official:default");
    expect(page.installation.key).toBe("official:default");
    expect(Object.keys(page.theme.lightVariables).length).toBeGreaterThan(0);
  });

  it.each([
    ["dark", "dark"],
    ["light", "light"],
    ["system", "light"],
    [undefined, "light"],
  ] as const)("reads the color mode %s as %s", async (cookie, expected) => {
    const page = await create().useCase.execute({ colorMode: cookie });

    expect(page.colorModePreference).toBe(expected);
  });
});
