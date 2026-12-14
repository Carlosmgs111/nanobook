import { serializeThemeCss } from "../../shared/ThemeCss";

export interface ThemeNavigationState {
  theme: string;
  key: string;
  variables: Record<string, string>;
  colorMode?: "light" | "dark";
  /** Variantes de las unidades Markdown (`unidad` → `variante`); lo ausente vale `default`. */
  markdown?: Record<string, string>;
}

export class ThemeNavigationController {
  constructor(private readonly root?: HTMLElement) {}

  apply(state: ThemeNavigationState) {
    const root = this.root ?? globalThis.document.documentElement;
    const document = root.ownerDocument ?? globalThis.document;
    let style = document.querySelector<HTMLStyleElement>("style[data-nanobook-theme]");
    if (!style) {
      style = document.createElement("style");
      style.dataset.nanobookTheme = "";
      document.head.append(style);
    }
    style.textContent = serializeThemeCss(state.variables);
    root.dataset.theme = state.theme;
    root.dataset.themeKey = state.key;
    if (state.colorMode) root.dataset.colorMode = state.colorMode;
    // `data-md-<unidad>` ↔ `dataset.md<Unidad>`: se retiran las del tema anterior antes de escribir las nuevas.
    for (const name of Object.keys(root.dataset)) if (/^md[A-Z]/.test(name)) delete root.dataset[name];
    for (const [unit, variant] of Object.entries(state.markdown ?? {})) {
      root.dataset[`md${unit.charAt(0).toUpperCase()}${unit.slice(1)}`] = variant;
    }
  }

  syncFromDocument() {
    const marker = document.querySelector<HTMLMetaElement>('meta[data-theme-state]');
    if (!marker) return;
    try {
      this.apply({
        theme: marker.dataset.theme ?? "default",
        key: marker.dataset.themeKey ?? "official:default",
        colorMode: marker.dataset.colorMode as ThemeNavigationState["colorMode"],
        variables: JSON.parse(marker.dataset.themeVariables ?? "{}"),
        markdown: JSON.parse(marker.dataset.themeMarkdown ?? "{}"),
      });
    } catch { /* SSR root already contains a safe complete theme. */ }
  }
}
