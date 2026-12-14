import { patternValues } from "../../shared/ThemePresets";
import type { ThemePackDefinition } from "../themePack";

const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

/**
 * Plano técnico: monocromo, líneas finas y rectas, tipografía monoespaciada y rayados, como un esquema de ingeniería.
 * Sus unidades Markdown usan la variante `blueprint` (los archivos de esta carpeta).
 */
export const blueprintTheme: ThemePackDefinition = {
  id: "blueprint",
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
