import { defaultTheme as defaultPack } from "../markdown/default/theme";
import { blueprintTheme as blueprintPack } from "../markdown/blueprint/theme";
import { densityValues } from "./ThemePresets";

export type OfficialThemeId = "default" | "blueprint";

/** Tema de reserva: toda referencia oficial desconocida o retirada se resuelve a él. */
export const DEFAULT_THEME_ID: OfficialThemeId = "default";

type ThemeValues = Readonly<Record<string, string>>;

export interface OfficialThemeDefinition {
  id: OfficialThemeId;
  light: ThemeValues;
  dark: ThemeValues;
  /** Variante elegida por unidad Markdown (ver `theme/markdown/units.ts`); lo no listado usa `default`. */
  markdown?: Readonly<Record<string, string>>;
}

const defaultTheme: OfficialThemeDefinition = { ...defaultPack, id: "default" };

const blueprintTheme: OfficialThemeDefinition = {
  id: "blueprint",
  light: { ...defaultTheme.light, ...blueprintPack.light },
  dark: { ...defaultTheme.dark, ...blueprintPack.dark },
  markdown: blueprintPack.markdown,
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
