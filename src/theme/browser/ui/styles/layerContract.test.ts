import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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
      "@layer theme, base, components, nb-theme, nb-components, utilities, nb-content, nb-overrides;",
    );
    expect(read(GLOBAL).split("\n")[0]).toBe('@import "../../theme/browser/ui/styles/layers.css";');
  });

  it("the page content (the Markdown units and rendering's structure.css) sits after utilities so it wins over the typography plugin", () => {
    const order = read(LAYERS).match(/@layer\s+([^;{]+);/)![1].split(",").map((name) => name.trim());
    expect(order.indexOf("nb-content")).toBeGreaterThan(order.indexOf("utilities"));
    expect(order.indexOf("nb-content")).toBeLessThan(order.indexOf("nb-overrides"));
    for (const sheet of ["page.css", "index.css"]) {
      expect(read(GLOBAL)).toContain(`@import "../../theme/markdown/${sheet}" layer(nb-content);`);
    }
    expect(read(GLOBAL)).toMatch(/rendering\/browser\/styles\/structure\.css" layer\(nb-content\)/);
  });

  it("the typography plugin only reaches the rendered Markdown (.md-body), never the page's .prose", () => {
    expect(read(GLOBAL)).toMatch(/@plugin "@tailwindcss\/typography"\s*\{\s*className:\s*md-body;\s*\}/);
    // Tailwind solo emite `.md-body` si la clase aparece en el código: cada contenedor de Markdown la lleva.
    expect(read("src/rendering/browser/ui/RenderedDocument.astro")).toContain('class="md-body"');
    expect(read("src/documents/browser/ui/pages/PreviewPage.astro")).toContain('class="md-body"');
  });

  it("both layouts fix the layer order inline, right after the charset and before any other sheet", () => {
    // Si la hoja de un componente llegara antes que global.css, su capa quedaría la última en prioridad.
    for (const layout of ["src/layouts/Layout.astro", "src/layouts/LandingLayout.astro"]) {
      const head = read(layout).split("<head>")[1].split("</head>")[0];
      const elements = [...head.matchAll(/<(meta|LayerOrder|ThemeHead|ClientRouter|title|link|style)\b/g)].map((match) => match[1]);
      expect(elements.slice(0, 2), layout).toEqual(["meta", "LayerOrder"]);
    }
    const component = read("src/theme/browser/ui/LayerOrder.astro");
    expect(component).toContain('layers.css?raw');
    expect(component).toContain("<style is:inline set:html={layerOrder}></style>");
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
    // Las hojas que importa una hoja ya en capa (p. ej. las unidades Markdown desde `markdown/index.css`) heredan su capa.
    for (const path of [...layeredByGlobal]) {
      if (!path.endsWith(".css") || !existsSync(path)) continue;
      for (const match of read(path).matchAll(/@import\s+["'](\.[^"']+)["']\s*;/g)) {
        layeredByGlobal.add(join(path, "..", match[1]).replaceAll("\\", "/"));
      }
    }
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
