import { serializeThemeCss, type ThemeCssVariables } from "../../shared/ThemeCss";
import { markdownAttribute } from "../../markdown/units";
import type { AppliedTheme } from "./ResolveTheme";

export interface ThemeInstallation {
  key: string;
  baseId: AppliedTheme["baseId"];
  variables: ThemeCssVariables;
  cssText: string;
  /** Variantes Markdown activas por unidad; las escribe el layout como `data-md-*` en `<html>`. */
  markdown: Readonly<Record<string, string>>;
  /** Los mismos datos como atributos de `<html>`, listos para esparcir. */
  attributes: Readonly<Record<string, string>>;
}

export class CompileTheme {
  execute(theme: AppliedTheme): ThemeInstallation {
    const variables = {
      ...theme.lightVariables,
      ...theme.darkVariables,
    };

    return {
      key: theme.key,
      baseId: theme.baseId,
      variables,
      cssText: serializeThemeCss(variables),
      markdown: theme.markdown,
      attributes: Object.fromEntries(Object.entries(theme.markdown).map(([unit, variant]) => [markdownAttribute(unit), variant])),
    };
  }
}
