import { patternValues } from "../../shared/ThemePresets";
import type { ThemePackDefinition } from "../themePack";

const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

/** Cian de registro: la única señal cromática del paquete (enlaces, marcas y trazos finos); el resto es tinta sobre papel. */
const SIGNAL_LIGHT = "#08808f";
const SIGNAL_DARK = "#3cc8dc";

/** Rayado diagonal de líneas finas en el color de señal; la opacidad la fija `decoration-pattern-contrast`. */
const signalStripes = (color: string) =>
  `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} var(--theme-decoration-pattern-contrast), transparent) 0 1px, transparent 1px var(--theme-decoration-pattern-step))`;

/** Resaltado de código sobre fondo oscuro (el bloque lo es en ambos modos): tinta clara, cian y un único acento rosa. */
const SYNTAX = {
  "md-syntax-comment": "#8d8a98",
  "md-syntax-punctuation": "#aaa7b4",
  "md-syntax-keyword": SIGNAL_DARK,
  "md-syntax-function": "#e9e7ed",
  "md-syntax-string": "#a6e6f0",
  "md-syntax-constant": "#ff7aa8",
} as const;

const SHARED = {
  "font-heading": MONO,
  "font-code": MONO,
  "control-radius": "0px",
  "panel-radius": "0px",
  "cover-radius": "0px",
  "cover-spine-width": "0px",
  "decoration-shadow": "none",
  "decoration-pattern-step": patternValues("stripes", "regular", "subtle").step,
} as const;

/**
 * Plano técnico: monocromo, líneas finas y rectas, tipografía monoespaciada y rayados, como un esquema de ingeniería.
 * Sus unidades Markdown usan la variante `blueprint` (los archivos de esta carpeta).
 */
export const blueprintTheme: ThemePackDefinition = {
  id: "blueprint",
  light: {
    "page-bg": "#e4e3e8",
    "surface-bg": "#f0eff3",
    "surface-raised": "#f8f7fa",
    text: "#1c191b",
    "text-muted": "#5d5962",
    accent: "#231f20",
    "accent-text": "#f4f3f6",
    border: "#8f8c97",
    "border-subtle": "#c6c4cd",
    "status-error": "#b3205f",
    "status-info": "#07788a",
    ...SHARED,
    ...SYNTAX,
    "decoration-pattern-image": signalStripes(SIGNAL_LIGHT),
    "decoration-pattern-contrast": "13%",
    "md-signal": SIGNAL_LIGHT,
    "md-link": "var(--theme-md-signal)",
    "md-quote-border": "var(--theme-text)",
  },
  dark: {
    "page-bg": "#141317",
    "surface-bg": "#1d1c22",
    "surface-raised": "#27262e",
    text: "#e9e7ed",
    "text-muted": "#a3a0ab",
    accent: "#e9e7ed",
    "accent-text": "#141317",
    border: "#6b6874",
    "border-subtle": "#34323b",
    "status-error": "#ff7aa8",
    "status-info": "#4fd0e2",
    ...SHARED,
    ...SYNTAX,
    "decoration-pattern-image": signalStripes(SIGNAL_DARK),
    "decoration-pattern-contrast": "11%",
    "md-signal": SIGNAL_DARK,
    "md-link": "var(--theme-md-signal)",
    "md-quote-border": "var(--theme-text)",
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
