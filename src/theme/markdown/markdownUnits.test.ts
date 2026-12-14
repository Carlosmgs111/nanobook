import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MARKDOWN_UNITS } from "./units";

const read = (path: string) => readFileSync(path, "utf8");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const sheet = (unit: string, variant: string) => `src/theme/markdown/${variant}/${unit}.css`;

describe("Markdown style units", () => {
  it("every package folder holds only indexed units and every indexed variant has its file", () => {
    const packages = readdirSync("src/theme/markdown", { withFileTypes: true }).filter((entry) => entry.isDirectory());
    const ids = MARKDOWN_UNITS.map((unit) => unit.id);
    for (const pack of packages) {
      // `theme.ts` es la definición del tema del paquete; el resto son hojas de elementos.
      const files = readdirSync(`src/theme/markdown/${pack.name}`)
        .filter((name) => name.endsWith(".css"))
        .map((name) => name.replace(/\.css$/, ""));
      for (const file of files) expect(ids, `${pack.name}/${file}`).toContain(file);
      for (const file of files) {
        const unit = MARKDOWN_UNITS.find((candidate) => candidate.id === file)!;
        expect(unit.variants, `${pack.name}/${file}`).toContain(pack.name);
      }
    }
    for (const unit of MARKDOWN_UNITS) {
      expect(unit.variants, unit.id).toContain("default");
      for (const variant of unit.variants) expect(existsSync(sheet(unit.id, variant)), `${variant}/${unit.id}`).toBe(true);
    }
  });

  it("index.css imports every variant sheet of every unit", () => {
    const index = read("src/theme/markdown/index.css");
    for (const unit of MARKDOWN_UNITS) {
      for (const variant of unit.variants) expect(index, `${variant}/${unit.id}`).toContain(`@import "./${variant}/${unit.id}.css";`);
    }
  });

  it.each(MARKDOWN_UNITS.map((unit) => [unit.id, unit] as const))("%s declares what its CSS reads and nothing else", (_id, unit) => {
    const css = unit.variants.map((variant) => stripComments(read(sheet(unit.id, variant)))).join("\n");
    const tokens = [...new Set([...css.matchAll(/var\(--theme-(md-[a-z-]+)/g)].map((match) => match[1]))].sort();
    expect(tokens).toEqual([...unit.tokens].sort());
    const hooks = [...new Set([...css.matchAll(/(?<![\w-])\.([a-zA-Z][\w-]*)/g)].map((match) => match[1]))]
      .filter((name) => name !== "md-body")
      .sort();
    expect(hooks).toEqual([...unit.hooks].sort());
  });

  it("units never name a theme or the page container, and a variant overrides through its attribute", () => {
    for (const unit of MARKDOWN_UNITS) {
      for (const variant of unit.variants) {
        const css = stripComments(read(sheet(unit.id, variant)));
        expect(css, `${unit.id}/${variant}`).not.toMatch(/data-theme=|\.prose\b/);
        if (variant !== "default") expect(css, `${unit.id}/${variant}`).toContain(`[data-md-${unit.id}="${variant}"]`);
      }
    }
  });
});
