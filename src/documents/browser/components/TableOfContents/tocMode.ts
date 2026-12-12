export type TocMode = "standard" | "compact";

/** Cookie donde el botón guarda el modo; el servidor la lee para entregar el índice ya en su modo. */
export const TOC_MODE_COOKIE = "nanobook-toc-mode";

export function normalizeTocMode(value: string | undefined): TocMode {
  return value === "compact" ? "compact" : "standard";
}
