import type { ThemePackDefinition } from "../themePack";

/** Cian de registro: la única señal cromática (enlaces, marcas, marco del código y trazos finos). */
const SIGNAL_LIGHT = "#08808f";
const SIGNAL_DARK = "#3cc8dc";

/** Rayado diagonal de líneas finas en el color de señal; la opacidad la fija `decoration-pattern-contrast`. */
const signalStripes = (color: string) =>
  `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} var(--theme-decoration-pattern-contrast), transparent) 0 1px, transparent 1px var(--theme-decoration-pattern-step))`;

/** Resaltado de código con cian y un único acento rosa sobre tinta clara. */
const SYNTAX = {
  "md-syntax-comment": "#8d8a98",
  "md-syntax-punctuation": "#aaa7b4",
  "md-syntax-keyword": SIGNAL_DARK,
  "md-syntax-function": "#e9e7ed",
  "md-syntax-string": "#a6e6f0",
  "md-syntax-constant": "#ff7aa8",
} as const;

/**
 * Plano técnico con señal: `blueprint` más un cian como acento, el rayado en cian fino, el resaltado de código en color
 * y estados de error e información afinados. No trae hojas propias: las unidades ya usan `md-signal`, que en la versión
 * simple vale tinta.
 */
export const blueprintSignalTheme: ThemePackDefinition = {
  id: "blueprint-signal",
  extends: "blueprint",
  light: {
    "status-error": "#b3205f",
    "status-info": "#07788a",
    "decoration-pattern-image": signalStripes(SIGNAL_LIGHT),
    "decoration-pattern-contrast": "13%",
    "md-signal": SIGNAL_LIGHT,
    "md-link": "var(--theme-md-signal)",
    "md-quote-border": "var(--theme-text)",
    ...SYNTAX,
  },
  dark: {
    "status-error": "#ff7aa8",
    "status-info": "#4fd0e2",
    "decoration-pattern-image": signalStripes(SIGNAL_DARK),
    "decoration-pattern-contrast": "11%",
    "md-signal": SIGNAL_DARK,
    "md-link": "var(--theme-md-signal)",
    "md-quote-border": "var(--theme-text)",
    ...SYNTAX,
  },
  markdown: {},
};
