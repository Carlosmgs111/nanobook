import { getApp } from "../../../application/server/Application";
import type { ResolvedNavigation } from "../../server";

/**
 * Para los componentes de navigation (en su frontmatter, en el servidor): piden la navegación de la
 * ruta con lo que ya trae la petición. El módulo identifica el libro y a quien mira, la construye una
 * vez por petición y nunca falla; `null` fuera de un libro, si quien mira no puede leerlo o si la
 * aplicación no compone navigation.
 */
export async function resolveNavigation(
  request: Request,
  params: Record<string, string | undefined>,
): Promise<ResolvedNavigation | null> {
  const app = await getApp();
  return app.navigationModule?.resolve(request, params.nanobookSlug) ?? null;
}
