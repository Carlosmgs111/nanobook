import type { AstroCookies } from "astro";
import { getApp } from "../../application/server/Application";
import { normalizeColorModePreference, type AppliedTheme, type ThemeInstallation } from "../../theme/server";

export interface PageTheme {
  theme: AppliedTheme;
  installation: ThemeInstallation;
  colorModePreference: ReturnType<typeof normalizeColorModePreference>;
}

/**
 * El tema de una página: el que trae la ruta (p. ej. el del nanobook) o, si no trae ninguno, el oficial
 * indicado; compilado para instalarlo, y con el modo de color que guardó quien mira en su cookie.
 * Lo comparten `Layout` y `LandingLayout`.
 */
export async function resolvePageTheme(
  cookies: AstroCookies,
  supplied: AppliedTheme | undefined,
  officialId = "monocromo",
): Promise<PageTheme> {
  const { themeModule } = await getApp();
  const theme = supplied ?? (await themeModule.resolveTheme.execute({ kind: "official", id: officialId }));
  return {
    theme,
    installation: themeModule.compileTheme.execute(theme),
    colorModePreference: normalizeColorModePreference(cookies.get("nanobook-color-mode")?.value),
  };
}
