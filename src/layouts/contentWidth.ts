export type ContentWidth = "constrained" | "full";

/** Cookie donde el control de ancho guarda la preferencia; el servidor la lee para entregar el HTML ya con el ancho elegido. */
export const CONTENT_WIDTH_COOKIE = "nanobook-content-width";

export function normalizeContentWidth(value: string | undefined): ContentWidth {
  return value === "full" ? "full" : "constrained";
}
