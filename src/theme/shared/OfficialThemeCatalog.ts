import {
  cornerImage,
  densityValues,
  patternValues,
  shadowValue,
} from "./ThemePresets";

export type OfficialThemeId = "default";

/** Id del único tema incluido; toda referencia oficial desconocida o retirada se resuelve a él. */
export const DEFAULT_THEME_ID: OfficialThemeId = "default";

type ThemeValues = Readonly<Record<string, string>>;

/**
 * Presentación del contenido (bloques de código y tablas) de los temas con textura: patrón en el `pre` y en la
 * cabecera de las tablas, franjas en las filas pares y cabecera con el color de acción. `classic` y `nanobook`
 * las dejan planas y quienes parten de ellos deben volver a pedir la textura.
 */
const texturedContent: ThemeValues = {
  "content-pattern-image": "var(--theme-decoration-pattern-image)",
  "table-banding": "var(--layer-1)",
  "table-header-fg": "var(--theme-action-primary)",
  "table-header-bg": "var(--layer-2)",
};

export interface OfficialThemeDefinition {
  id: OfficialThemeId;
  light: ThemeValues;
  dark: ThemeValues;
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
    "decoration-corner-image": "none",
    "decoration-shadow": "none",
    "content-pattern-image": "none",
    "table-banding": "transparent",
    "table-header-fg": "var(--theme-content-muted)",
    "table-header-bg": "var(--theme-surface-raised)",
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
    "decoration-corner-image": "none",
    "decoration-shadow": "none",
    "content-pattern-image": "none",
    "table-banding": "transparent",
    "table-header-fg": "var(--theme-content-muted)",
    "table-header-bg": "var(--theme-surface-raised)",
  },
};

const defaultTheme: OfficialThemeDefinition = {
  id: "default",
  light: {
    ...base.light,
    ...texturedContent,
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
    ...texturedContent,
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

export class OfficialThemeCatalog {
  private readonly definition = defaultTheme;

  /** Cualquier id (incluidos los de temas retirados) resuelve al tema por defecto. */
  get(_id?: string): OfficialThemeDefinition {
    const definition = this.definition;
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
      "paragraph-gap": "1.25rem",
      "reading-measure": "100%",
      "space-inline": densityValues(defaultDensity).inline,
      "space-block": densityValues(defaultDensity).block,
      "space-section": densityValues(defaultDensity).section,
    });
    return {
      id: definition.id,
      light: complete(definition.light, "light"),
      dark: complete(definition.dark, "dark"),
    };
  }
}
