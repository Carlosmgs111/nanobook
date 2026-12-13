import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * El CSS sin capa gana a todas las capas, así que un solo estilo fuera de `nb-*` desordena la cascada sin
 * que nada falle. Recorre todo `src` para que un módulo nuevo quede cubierto sin registrarse.
 */
const LAYERS = "src/theme/browser/ui/styles/layers.css";
const GLOBAL = "src/shared/styles/global.css";

// Su <style> tiene cambios sin commit en otra rama: se envuelve cuando se integren, y entonces se quita de aquí.
const PENDING = new Set(["src/layouts/components/SidePanel.astro"]);

const files = (extension: string) =>
  (readdirSync("src", { recursive: true }) as string[])
    .map((path) => `src/${path.replaceAll("\\", "/")}`)
    .filter((path) => path.endsWith(extension) && !/\.test\.[cm]?[jt]sx?$/.test(path));

const read = (path: string) => readFileSync(path, "utf8");
const firstRule = (css: string) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*@(?:reference|import)\b[^;]*;/gm, "")
    .trim();

describe("cascade layers", () => {
  it("declares the project's layers after Tailwind's, with ours before utilities and the overrides after", () => {
    expect(read(LAYERS)).toContain(
      "@layer theme, base, components, nb-theme, nb-components, utilities, nb-overrides;",
    );
    expect(read(GLOBAL).split("\n")[0]).toBe('@import "../../theme/browser/ui/styles/layers.css";');
  });

  it("every <style> of a component is inside an nb-* layer", () => {
    const offenders: string[] = [];
    let checked = 0;
    for (const path of files(".astro")) {
      if (PENDING.has(path)) continue;
      for (const match of read(path).matchAll(/<style(?![^>]*\bis:inline\b)[^>]*>([\s\S]*?)<\/style>/g)) {
        checked++;
        if (!/^@layer nb-[a-z-]+\s*\{/.test(firstRule(match[1]))) offenders.push(path);
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(offenders).toEqual([]);
  });

  it("every stylesheet is inside an nb-* layer, by wrapper or by the layer() of its import in global.css", () => {
    const layeredByGlobal = new Set(
      [...read(GLOBAL).matchAll(/@import\s+["']([^"']+)["']\s+layer\(nb-[a-z-]+\)/g)].map((match) =>
        match[1].replace(/^(\.\.\/)+/, "src/").replace(/^\.\//, "src/shared/styles/"),
      ),
    );
    const offenders = files(".css").filter(
      (path) =>
        path !== LAYERS &&
        path !== GLOBAL && // solo importa; su última comprobación es el test siguiente
        !layeredByGlobal.has(path) &&
        !/^@layer nb-[a-z-]+\s*\{/.test(firstRule(read(path))),
    );
    expect(offenders).toEqual([]);
  });

  it("global.css imports nothing outside a layer except the layer order and Tailwind", () => {
    const unlayered = [...read(GLOBAL).matchAll(/@import\s+["']([^"']+)["']([^;]*);/g)]
      .filter((match) => !/layer\(nb-/.test(match[2]))
      .map((match) => match[1])
      .filter((path) => path !== "tailwindcss" && !path.endsWith("layers.css"));
    expect(unlayered).toEqual([]);
  });
});
