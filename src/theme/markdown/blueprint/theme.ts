import type { ThemePackDefinition } from "../themePack";

const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

/** Forma común de los dos modos: rectas, monoespaciada, sin sombras ni radios. */
const SHAPE = {
  "font-heading": MONO,
  "font-code": MONO,
  "control-radius": "0px",
  "panel-radius": "0px",
  "cover-radius": "0px",
  "cover-spine-width": "0px",
  // Sin sombras, rayado ni cuadrícula de fondo: el relieve lo dan los escalones entre capas y los bordes finos.
  "decoration-shadow": "none",
  "decoration-pattern-image": "none",
} as const;

/** Resaltado de código tonal, sin color: escalas de tinta sobre el bloque oscuro. */
const SYNTAX = {
  "md-syntax-comment": "#8a8788",
  "md-syntax-punctuation": "#a9a6a7",
  "md-syntax-keyword": "#ffffff",
  "md-syntax-function": "#dcdadb",
  "md-syntax-string": "#bdbabb",
  "md-syntax-constant": "#dcdadb",
} as const;

/**
 * Plano técnico simple: tinta sobre papel gris, líneas finas y rectas, tipografía monoespaciada y rayado gris.
 * Sus unidades Markdown usan la variante `blueprint` (los archivos de esta carpeta); `blueprint-signal` la extiende.
 */
export const blueprintTheme: ThemePackDefinition = {
  id: "blueprint",
  extends: "default",
  light: {
    "page-bg": "#e2e2e3",
    "surface-bg": "#eeeeef",
    "surface-raised": "#f6f6f7",
    text: "#1f1c1d",
    "text-muted": "#6a6768",
    accent: "#231f20",
    "accent-text": "#f3f3f4",
    border: "#8d8a8b",
    "border-subtle": "#c3c1c2",
    ...SHAPE,
    ...SYNTAX,
  },
  dark: {
    // Escalones de ~1.2 de luminancia entre página, hoja y raised: con menos, las capas no se distinguen en oscuro.
    "page-bg": "#0a090a",
    "surface-bg": "#212021",
    "surface-raised": "#302f30",
    text: "#ecebec",
    "text-muted": "#a9a6a7",
    accent: "#ecebec",
    "accent-text": "#0a090a",
    border: "#6f6c6d",
    "border-subtle": "#403e3f",
    ...SHAPE,
    ...SYNTAX,
    // El bloque de código se hunde por debajo de la hoja para que se distinga y la cabecera de tabla pese.
    "md-pre-bg": "#0a090a",
    "md-pre-fg": "#ecebec",
    "decoration-pattern-contrast": "6%",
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
