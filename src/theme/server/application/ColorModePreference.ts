export type ColorModePreference = "light" | "dark";
export function normalizeColorModePreference(
  value: string | undefined
): ColorModePreference {
  return value === "light" || value === "dark"
    ? value
    : "light";
}

/** Cookie donde `ColorModeToggle` guarda el modo de color y de donde lo lee el servidor al pintar la página. */
export const COLOR_MODE_COOKIE = "nanobook-color-mode";
