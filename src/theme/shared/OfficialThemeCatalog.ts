import {
  densityValues,
  patternValues,
  shadowValue,
} from "./ThemePresets";

export type OfficialThemeId = "default" | "blueprint";

/** Tema de reserva: toda referencia oficial desconocida o retirada se resuelve a él. */
export const DEFAULT_THEME_ID: OfficialThemeId = "default";

type ThemeValues = Readonly<Record<string, string>>;

/**
 * Configuración del Markdown del tema `default`: qué color o superficie recibe cada elemento renderizado. El contrato
 * los conecta con el plugin de tipografía en cada unidad de `theme/markdown/`, que también los lee en sus reglas de forma.
 * Los dos modos declaran las mismas claves; el bloque de código es lo único que cambia entre ellos.
 */
const markdown: ThemeValues = {
  "md-text": "var(--theme-text)",
  "md-heading": "var(--theme-text)",
  "md-link": "var(--theme-link)",
  "md-strong": "var(--theme-text)",
  "md-marker": "var(--theme-accent)",
  "md-rule": "var(--theme-border)",
  "md-caption": "var(--theme-text-muted)",
  "md-quote-text": "var(--theme-text)",
  "md-quote-border": "var(--theme-border-medium)",
  "md-quote-bg": "color-mix(in srgb, var(--theme-surface-bg) 88%, var(--theme-text) 12%)",
  "md-code-fg": "var(--theme-text)",
  "md-code-bg": "var(--theme-surface-raised)",
  "md-code-border": "var(--theme-border-medium)",
  "md-table-bg": "var(--theme-surface-raised)",
  "md-table-border": "var(--theme-border-soft)",
  "md-table-head-fg": "var(--theme-accent)",
  "md-table-head-bg": "color-mix(in srgb, var(--theme-text) 6%, transparent)",
  "md-table-band": "color-mix(in srgb, var(--theme-text) 3%, transparent)",
  "md-surface": "color-mix(in srgb, var(--theme-text) 3%, transparent)",
  "md-surface-inner": "color-mix(in srgb, var(--theme-text) 6%, transparent)",
  "md-surface-strong": "color-mix(in srgb, var(--theme-text) 12%, transparent)",
  "md-accent": "var(--theme-accent)",
  "md-accent-text": "var(--theme-accent-text)",
};

export interface OfficialThemeDefinition {
  id: OfficialThemeId;
  light: ThemeValues;
  dark: ThemeValues;
  /** Variante elegida por unidad Markdown (ver `theme/markdown/units.ts`); lo no listado usa `default`. */
  markdown?: Readonly<Record<string, string>>;
}

const base: OfficialThemeDefinition = {
  id: "default",
  light: {
    "page-bg": "#f1f2f4",
    "surface-bg": "#ffffff",
    text: "#1c1d20",
    "text-muted": "#686b70",
    accent: "#101114",
    "accent-text": "#f1f2f4",
    "status-error": "#b42318",
    "status-warning": "#765000",
    "status-success": "#176b46",
    "status-info": "#205d87",
    border: "rgba(24, 28, 34, 0.14)",
    "border-subtle": "rgba(24, 28, 34, 0.07)",
    "font-body": "system-ui, sans-serif",
    "font-heading": "system-ui, sans-serif",
    "font-code": "ui-monospace, monospace",
    "font-scale": "1rem",
    "control-radius": "0px",
    "panel-radius": "0px",
    "content-gap": "1.5rem",
    "decoration-pattern-image": patternValues("grid", "fine", "subtle").image,
    "decoration-pattern-step": patternValues("grid", "coarse", "subtle").step,
    "decoration-pattern-contrast": patternValues("grid", "fine", "subtle").contrast,
    "cover-radius": "0px",
    "cover-spine-width": "0px",
    "decoration-shadow": "none",
  },
  dark: {
    "page-bg": "#131517",
    "surface-bg": "#1b1e21",
    text: "#eceff1",
    "text-muted": "#a1a6ac",
    accent: "#ffffff",
    "accent-text": "#131517",
    "status-error": "#ff8b82",
    "status-warning": "#ffd166",
    "status-success": "#79d6a4",
    "status-info": "#8fc9ff",
    border: "rgba(236, 239, 241, 0.16)",
    "border-subtle": "rgba(236, 239, 241, 0.07)",
    "font-body": "system-ui, sans-serif",
    "font-heading": "system-ui, sans-serif",
    "font-code": "ui-monospace, monospace",
    "font-scale": "1rem",
    "control-radius": "0px",
    "panel-radius": "0px",
    "content-gap": "1.5rem",
    "decoration-pattern-image": patternValues("grid", "fine", "subtle").image,
    "decoration-pattern-step": patternValues("grid", "coarse", "subtle").step,
    "decoration-pattern-contrast": patternValues("grid", "fine", "subtle").contrast,
    "cover-radius": "0px",
    "cover-spine-width": "0px",
    "decoration-shadow": "none",
  },
};

const defaultTheme: OfficialThemeDefinition = {
  id: "default",
  light: {
    ...base.light,
    ...markdown,
    "md-pre-bg": "color-mix(in srgb, var(--theme-text) 88%, var(--theme-page-bg) 12%)",
    "md-pre-fg": "var(--theme-page-bg)",
    "page-bg": "#f1f1ee",
    "surface-bg": "#fdfdfb",
    text: "#1b1b1a",
    "text-muted": "#585856",
    accent: "#20201f",
    "accent-text": "#ffffff",
    "surface-raised": "#ffffff",
    border: "#c6c6c2",
    "border-subtle": "#e0e0dc",
    "control-radius": "5px",
    "panel-radius": "5px",
    "content-gap": "1.5rem",
    "cover-radius": "3px 9px 9px 3px",
    "cover-spine-width": "9px",
    "decoration-shadow": shadowValue("offset"),
  },
  dark: {
    ...base.dark,
    ...markdown,
    "md-pre-bg": "var(--theme-surface-bg)",
    "md-pre-fg": "var(--theme-text)",
    "page-bg": "#171716",
    "surface-bg": "#222220",
    text: "#f0f0ec",
    "text-muted": "#b8b8b2",
    accent: "#f0f0ec",
    "accent-text": "#1b1b1a",
    "surface-raised": "#2c2c2a",
    border: "#484844",
    "border-subtle": "#343432",
    "control-radius": "5px",
    "panel-radius": "5px",
    "content-gap": "1.5rem",
    "cover-radius": "3px 9px 9px 3px",
    "cover-spine-width": "9px",
    "decoration-shadow": shadowValue("offset"),
  },
};

const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

/**
 * Plano técnico: monocromo, líneas finas y rectas, tipografía monoespaciada y rayados, como un esquema de ingeniería.
 * Sus unidades Markdown usan la variante `blueprint`.
 */
const blueprintTheme: OfficialThemeDefinition = {
  id: "blueprint",
  light: {
    ...defaultTheme.light,
    "page-bg": "#e2e2e3",
    "surface-bg": "#eeeeef",
    "surface-raised": "#f6f6f7",
    text: "#1f1c1d",
    "text-muted": "#6a6768",
    accent: "#231f20",
    "accent-text": "#f3f3f4",
    border: "#8d8a8b",
    "border-subtle": "#c3c1c2",
    "font-heading": MONO,
    "font-code": MONO,
    "control-radius": "0px",
    "panel-radius": "0px",
    "cover-radius": "0px",
    "cover-spine-width": "0px",
    "decoration-shadow": "none",
    "decoration-pattern-image": patternValues("stripes", "fine", "subtle").image,
    "decoration-pattern-step": patternValues("stripes", "regular", "subtle").step,
    "decoration-pattern-contrast": patternValues("stripes", "fine", "subtle").contrast,
  },
  dark: {
    ...defaultTheme.dark,
    "page-bg": "#161516",
    "surface-bg": "#201f20",
    "surface-raised": "#2a292a",
    text: "#e7e5e6",
    "text-muted": "#a19e9f",
    accent: "#e7e5e6",
    "accent-text": "#161516",
    border: "#6c696a",
    "border-subtle": "#383637",
    "font-heading": MONO,
    "font-code": MONO,
    "control-radius": "0px",
    "panel-radius": "0px",
    "cover-radius": "0px",
    "cover-spine-width": "0px",
    "decoration-shadow": "none",
    "decoration-pattern-image": patternValues("stripes", "fine", "subtle").image,
    "decoration-pattern-step": patternValues("stripes", "regular", "subtle").step,
    "decoration-pattern-contrast": patternValues("stripes", "fine", "subtle").contrast,
  },
  markdown: {
    heading: "blueprint",
    link: "blueprint",
    list: "blueprint",
    hr: "blueprint",
    quote: "blueprint",
    code: "blueprint",
    table: "blueprint",
    details: "blueprint",
    callout: "blueprint",
  },
};

const OFFICIAL_THEMES: Readonly<Record<string, OfficialThemeDefinition>> = {
  default: defaultTheme,
  blueprint: blueprintTheme,
};

export class OfficialThemeCatalog {
  /** Un id desconocido (incluidos los de temas retirados) resuelve al tema por defecto. */
  get(id?: string): OfficialThemeDefinition {
    const definition = (id !== undefined && Object.hasOwn(OFFICIAL_THEMES, id) ? OFFICIAL_THEMES[id] : undefined) ?? defaultTheme;
    const defaultDensity = "comfortable";
    const complete = (values: ThemeValues, mode: "light" | "dark") => ({
      ...values,
      link: values.accent,
      "focus-ring": values.accent,
      "selection-bg": values.accent,
      "selection-text": values["accent-text"],
      "surface-raised":
        values["surface-raised"] ??
        `color-mix(in srgb, var(--theme-${mode}-surface-bg) 92%, var(--theme-${mode}-text) 8%)`,
      "body-line-height": "1.75",
      "heading-scale": "1",
      "space-inline": densityValues(defaultDensity).inline,
      "space-block": densityValues(defaultDensity).block,
      "space-section": densityValues(defaultDensity).section,
    });
    return {
      id: definition.id,
      light: complete(definition.light, "light"),
      dark: complete(definition.dark, "dark"),
      markdown: definition.markdown ?? {},
    };
  }
}
