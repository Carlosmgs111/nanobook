import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import type { Element, Root } from "hast";
import {
  bundledLanguages,
  bundledThemes,
  getSingletonHighlighter,
  type BundledLanguage,
  type ThemeRegistrationRaw,
} from "shiki";
import { createCssVariablesTheme } from "shiki/core";
import type { Plugin } from "unified";

/** Tema oficial de Shiki del que salen los valores de respaldo del resaltado. */
const FALLBACK_THEME = "github-dark";

/** Color de la primera regla del tema oficial cuya `scope` es exactamente ésa, probando de lo concreto a lo general. */
function scopeColor(theme: ThemeRegistrationRaw, scope: string): string | undefined {
  const parts = scope.split(".");
  for (let length = parts.length; length > 0; length -= 1) {
    const wanted = parts.slice(0, length).join(".");
    const rules = theme.tokenColors ?? theme.settings ?? [];
    const rule = rules.find((setting) => [setting.scope ?? []].flat().includes(wanted));
    if (rule?.settings?.foreground) return rule.settings.foreground;
  }
  return undefined;
}

/**
 * El resaltado no lleva colores propios: Shiki escribe `var(--shiki-foreground)`, `var(--shiki-background)` y
 * `var(--shiki-token-*)`, y es el tema de la aplicación (`theme`, contrato Markdown) quien les da valor. Con un tema
 * fijo como `github-dark`, Shiki escribe los colores en línea en cada `pre` y ninguna regla del tema puede cambiarlos.
 * Si el tema de la aplicación no define una variable, vale la del tema oficial `github-dark` (el `var()` de respaldo).
 */
let shikiTheme: ReturnType<typeof createCssVariablesTheme> | undefined;
export async function getShikiTheme() {
  if (shikiTheme) return shikiTheme;
  const official = (await bundledThemes[FALLBACK_THEME]()).default as ThemeRegistrationRaw;
  const foreground = official.colors?.["editor.foreground"];
  const defaults: Record<string, string | undefined> = {
    foreground,
    background: official.colors?.["editor.background"],
    "token-comment": scopeColor(official, "comment"),
    "token-constant": scopeColor(official, "constant"),
    "token-keyword": scopeColor(official, "keyword"),
    "token-function": scopeColor(official, "entity.name.function"),
    "token-string": scopeColor(official, "string"),
    "token-string-expression": scopeColor(official, "string"),
    "token-parameter": scopeColor(official, "variable.parameter.function") ?? foreground,
    "token-punctuation": scopeColor(official, "punctuation") ?? foreground,
    "token-link": scopeColor(official, "string"),
  };
  shikiTheme = createCssVariablesTheme({
    name: "css-variables",
    variablePrefix: "--shiki-",
    variableDefaults: Object.fromEntries(Object.entries(defaults).filter((entry): entry is [string, string] => !!entry[1])),
  });
  return shikiTheme;
}

/** Lenguajes que piden las fences del árbol (`language-xxx` en el `<code>`), tal como los escribió el autor. */
function collectLanguages(tree: Root): Set<string> {
  const found = new Set<string>();
  const walk = (parent: Root | Element): void => {
    for (const child of parent.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "code" && Array.isArray(child.properties?.className)) {
        for (const name of child.properties.className) {
          if (typeof name === "string" && name.startsWith("language-")) found.add(name.slice("language-".length));
        }
      }
      walk(child);
    }
  };
  walk(tree);
  return found;
}

/**
 * Resaltado con Shiki que carga solo los lenguajes que usa cada documento.
 *
 * `@shikijs/rehype` sin `langs` carga los ~300 lenguajes empaquetados al inicializar: unos 4 s
 * locales y hasta 6 s en una función fría de Vercel, aunque el documento no tenga código.
 * Aquí el resaltador nace sin lenguajes y cada uno se carga la primera vez que aparece (unos
 * milisegundos); un lenguaje desconocido se deja como código sin resaltar, igual que antes.
 */
export const rehypeShikiLazy: Plugin<[], Root> = function () {
  let transform: Promise<(tree: Root) => unknown> | undefined;

  return async (tree) => {
    const theme = await getShikiTheme();
    const highlighter = await getSingletonHighlighter({ themes: [theme], langs: [] });

    const wanted = [...collectLanguages(tree)].filter((name) => Object.hasOwn(bundledLanguages, name));
    await Promise.all(wanted.map((name) => highlighter.loadLanguage(name as BundledLanguage)));

    transform ??= Promise.resolve(
      rehypeShikiFromHighlighter.call(this, highlighter, { theme: theme.name as string }) as (tree: Root) => unknown,
    );
    await (await transform)(tree);
  };
};
