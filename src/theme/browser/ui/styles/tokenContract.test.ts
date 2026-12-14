import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MARKDOWN_UNITS } from "../../../markdown/units";

/**
 * Recorre todo `src` en vez de listar archivos: un módulo nuevo queda cubierto sin registrarse en ninguna lista.
 * Comprueba dos cosas que ningún otro test ve: que cada `var(--theme-*)` exista en el contrato y que los
 * estilos de los módulos no fijen colores literales.
 */
const CONTRACT = "src/theme/browser/ui/styles/contract.css";

const sources = (extensions: readonly string[]) =>
  (readdirSync("src", { recursive: true }) as string[])
    .map((path) => `src/${path.replaceAll("\\", "/")}`)
    .filter((path) => extensions.some((extension) => path.endsWith(extension)) && !/\.test\.[cm]?[jt]sx?$/.test(path));

const contract = readFileSync(CONTRACT, "utf8");
// Las variables `--theme-light-*` y `--theme-dark-*` las instala el tema compilado en `<style data-nanobook-theme>`.
const installedByTheme = /^--theme-(?:light|dark)-/;
const defined = new Set([...contract.matchAll(/(--theme-[a-z0-9-]+)\s*:/g)].map((match) => match[1]));

describe("token contract, walking every source file", () => {
  it("walks the project (not an empty list)", () => {
    expect(sources([".css", ".astro", ".ts"]).length).toBeGreaterThan(100);
    expect(defined.size).toBeGreaterThan(35);
  });

  it("every var(--theme-*) names a token the contract defines", () => {
    const unknown: string[] = [];
    for (const path of sources([".css", ".astro", ".ts"])) {
      for (const match of readFileSync(path, "utf8").matchAll(/var\(\s*(--theme-[a-z0-9-]+)/g)) {
        const name = match[1];
        if (!defined.has(name) && !installedByTheme.test(name)) unknown.push(`${path}: ${name}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it("a module token --nb-<id>-* is declared and only used by the module that owns it", () => {
    // Provisional: el id sale hoy del directorio del módulo; pasará al campo explícito de su registro.
    const owners: Record<string, string> = { navigation: "src/navigation/", layouts: "src/layouts/" };
    const declared = new Set<string>();
    const uses: Array<[string, string]> = [];
    for (const path of sources([".css", ".astro", ".ts"])) {
      const source = readFileSync(path, "utf8");
      for (const match of source.matchAll(/(--nb-[a-z0-9-]+)\s*:/g)) declared.add(match[1]);
      for (const match of source.matchAll(/var\(\s*(--nb-[a-z0-9-]+)/g)) uses.push([path, match[1]]);
    }
    const problems: string[] = [];
    for (const [path, name] of uses) {
      const id = Object.keys(owners).find((candidate) => name.startsWith(`--nb-${candidate}-`));
      if (!id) problems.push(`${path}: ${name} no pertenece a ningún módulo conocido`);
      else if (!path.startsWith(owners[id])) problems.push(`${path}: ${name} es de ${id}`);
      if (!declared.has(name)) problems.push(`${path}: ${name} no se declara en ninguna hoja`);
    }
    expect(uses.length).toBeGreaterThan(5);
    expect(problems).toEqual([]);
  });

  it("module styles never set a literal color; they use the theme's tokens", () => {
    const literal = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\(/;
    const offenders: string[] = [];
    for (const path of sources([".css", ".astro"])) {
      // El contrato es quien define los valores; el resto solo los consume.
      if (path === CONTRACT) continue;
      const lines = readFileSync(path, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (literal.test(line)) offenders.push(`${path}:${index + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("every --theme-md-* the Markdown sheets read is mapped by the contract and wired to the plugin or a shape rule", () => {
    const contract = readFileSync("src/theme/browser/ui/styles/contract.css", "utf8");
    const sheets = MARKDOWN_UNITS.map((unit) => readFileSync(`src/theme/markdown/default/${unit.id}.css`, "utf8")).join("\n");
    const used = new Set([...sheets.matchAll(/var\((--theme-md-[a-z-]+)/g)].map((match) => match[1]));
    expect(used.size).toBeGreaterThan(15);
    for (const name of used) {
      expect(contract, name).toContain(`${name}: var(${name.replace("--theme-", "--theme-light-")});`);
      expect(contract, name).toContain(`${name}: var(${name.replace("--theme-", "--theme-dark-")});`);
    }
    expect(sheets).toContain("--tw-prose-pre-bg: var(--theme-md-pre-bg)");
  });
});
