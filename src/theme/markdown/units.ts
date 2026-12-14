/**
 * Índice de las unidades de estilo del Markdown. Cada elemento renderizado tiene una unidad: su CSS (la variante
 * `default` es la base; una variante alternativa sobrescribe con `:root[data-md-<id>="<variante>"] .md-body ...`),
 * los tokens `--theme-md-*` que lee y los ganchos de clase de `rendering` a los que apunta.
 * `markdownUnits.test.ts` comprueba que el índice, los archivos y el CSS coinciden.
 */
export interface MarkdownUnit {
  /** Nombre del archivo de la unidad dentro de cada paquete (`src/theme/markdown/<variante>/<id>.css`). */
  readonly id: string;
  /** Variantes disponibles; `default` existe siempre. */
  readonly variants: readonly string[];
  /** Tokens `--theme-md-*` que lee su CSS. */
  readonly tokens: readonly string[];
  /** Clases que la unidad usa en sus selectores, además de `.md-body`. */
  readonly hooks: readonly string[];
}

export const MARKDOWN_UNITS: readonly MarkdownUnit[] = [
  { id: "text", variants: ["default"], tokens: ["md-caption", "md-strong", "md-text"], hooks: [] },
  { id: "heading", variants: ["default", "blueprint"], tokens: ["md-caption", "md-heading", "md-link", "md-rule", "md-signal"], hooks: [] },
  { id: "link", variants: ["default", "blueprint"], tokens: ["md-link"], hooks: [] },
  {
    id: "list",
    variants: ["default", "blueprint"],
    tokens: ["md-marker", "md-rule", "md-signal", "md-surface", "md-surface-inner", "md-surface-strong"],
    hooks: ["contains-task-list"],
  },
  { id: "hr", variants: ["default", "blueprint"], tokens: ["md-rule", "md-signal"], hooks: [] },
  { id: "quote", variants: ["default", "blueprint"], tokens: ["md-quote-bg", "md-quote-border", "md-quote-text", "md-surface-inner", "md-surface-strong"], hooks: [] },
  {
    id: "code",
    variants: ["default", "blueprint"],
    tokens: ["md-code-bg", "md-code-border", "md-code-fg", "md-pre-bg", "md-pre-fg", "md-signal", "md-syntax-comment", "md-syntax-constant", "md-syntax-function", "md-syntax-keyword", "md-syntax-punctuation", "md-syntax-string"],
    hooks: [],
  },
  { id: "table", variants: ["default", "blueprint"], tokens: ["md-pre-bg", "md-pre-fg", "md-table-band", "md-table-bg", "md-table-border", "md-table-head-bg", "md-table-head-fg"], hooks: [] },
  { id: "task", variants: ["default"], tokens: ["md-accent", "md-accent-text"], hooks: [] },
  {
    id: "details",
    variants: ["default", "blueprint"],
    tokens: ["md-accent", "md-pre-bg", "md-pre-fg", "md-rule", "md-surface", "md-surface-inner", "md-table-border"],
    hooks: ["md-details", "md-details-content", "md-details-summary"],
  },
  {
    id: "callout",
    variants: ["default", "blueprint"],
    tokens: ["md-accent", "md-pre-bg", "md-pre-fg", "md-rule", "md-surface", "md-table-bg"],
    hooks: ["callout", "callout-content", "callout-info", "callout-note", "callout-tip", "callout-title", "callout-warning"],
  },
];

/** Atributo de `<html>` que activa una variante: `data-md-<unidad>="<variante>"`. Sin atributo vale `default`. */
export const markdownAttribute = (unitId: string) => `data-md-${unitId}`;

/** Variantes elegibles por unidad, para validar la selección de un tema. */
export const MARKDOWN_VARIANTS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  MARKDOWN_UNITS.map((unit) => [unit.id, unit.variants]),
);
