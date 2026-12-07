import { getApp } from "../../../application/server/Application";
import type { ResolvedNavigation } from "../../server";
import type { DocumentPageContext } from "../../../documents/server";

/**
 * Para los componentes de navigation (en su frontmatter, en el servidor): piden la navegación del libro
 * que nombra el contexto de la página de documents. El módulo identifica a quien mira con la petición,
 * la construye una vez por petición y nunca falla; `null` sin contexto (fuera de una página de
 * documents), si quien mira no puede leer el libro o si la aplicación no compone navigation.
 */
export async function resolveNavigation(
  request: Request,
  context: DocumentPageContext | undefined,
): Promise<ResolvedNavigation | null> {
  if (!context) return null;
  const app = await getApp();
  return app.navigationModule?.resolve(request, context.nanobookSlug) ?? null;
}
