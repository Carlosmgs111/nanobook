import { defaultTheme as defaultPack } from "../markdown/default/theme";
import { blueprintTheme as blueprintPack } from "../markdown/blueprint/theme";
import { blueprintSignalTheme as blueprintSignalPack } from "../markdown/blueprint-signal/theme";
import type { ThemePackDefinition } from "../markdown/themePack";
import { densityValues } from "./ThemePresets";

export type OfficialThemeId = "default" | "blueprint" | "blueprint-signal";

/** Ids de los temas incluidos, en el orden en que se ofrecen. */
export const OFFICIAL_THEME_IDS: readonly OfficialThemeId[] = ["default", "blueprint", "blueprint-signal"];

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

const PACKS: Readonly<Record<OfficialThemeId, ThemePackDefinition>> = {
  default: defaultPack,
  blueprint: blueprintPack,
  "blueprint-signal": blueprintSignalPack,
};

/** Compone un paquete sobre la cadena de paquetes que extiende: lo propio reemplaza a lo heredado. */
function compose(id: OfficialThemeId, seen: readonly string[] = []): OfficialThemeDefinition {
  const pack = PACKS[id];
  if (!pack.extends || seen.includes(id)) return { id, light: pack.light, dark: pack.dark, markdown: pack.markdown };
  const parent = compose(pack.extends as OfficialThemeId, [...seen, id]);
  return {
    id,
    light: { ...parent.light, ...pack.light },
    dark: { ...parent.dark, ...pack.dark },
    markdown: { ...parent.markdown, ...pack.markdown },
  };
}

const OFFICIAL_THEMES: Readonly<Record<string, OfficialThemeDefinition>> = Object.fromEntries(
  OFFICIAL_THEME_IDS.map((id) => [id, compose(id)]),
);
const defaultTheme = OFFICIAL_THEMES[DEFAULT_THEME_ID];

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
