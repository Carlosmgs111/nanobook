import { normalizeColorModePreference, type ColorModePreference } from "./ColorModePreference";
import type { CompileTheme, ThemeInstallation } from "./CompileTheme";
import type { AppliedTheme, ResolveTheme, ThemeReference } from "./ResolveTheme";

export interface PageTheme {
  theme: AppliedTheme;
  installation: ThemeInstallation;
  colorModePreference: ColorModePreference;
}

export interface PageThemeRequest {
  /** La referencia al tema que trae la ruta (p. ej. la del nanobook). Sin ella se usa el oficial indicado. */
  supplied?: ThemeReference;
  /** Tema oficial de reserva; por defecto `monocromo`. */
  officialId?: string;
  /** Valor crudo de la cookie del modo de color; cualquier cosa distinta de `light`/`dark` es `light`. */
  colorMode?: string;
}

/**
 * El tema de una página: el que trae la ruta o, si no trae ninguno, el oficial indicado; compilado para
 * instalarlo en el `<head>`, y con el modo de color que guardó quien mira en su cookie.
 */
export class ResolvePageTheme {
  constructor(
    private readonly resolveTheme: ResolveTheme,
    private readonly compileTheme: CompileTheme,
  ) {}

  async execute({ supplied, officialId = "monocromo", colorMode }: PageThemeRequest = {}): Promise<PageTheme> {
    const theme = await this.resolveTheme.execute(supplied ?? { kind: "official", id: officialId });
    return {
      theme,
      installation: this.compileTheme.execute(theme),
      colorModePreference: normalizeColorModePreference(colorMode),
    };
  }
}
