import type { Subject } from "../../../authorization/server";
import { getApp } from "../../../application/server/Application";
import type { NavigationBook, NavigationService } from "../../server";

/**
 * Para los componentes de navigation (en su frontmatter, en el servidor): piden la navegación con las
 * identidades del libro y del lector. El módulo la construye una vez por petición y nunca falla.
 */
export async function resolveNavigation(
  request: Request,
  book: NavigationBook,
  viewer: Subject,
): Promise<NavigationService> {
  const app = await getApp();
  return app.navigationModule.resolve(request, { nanobook: book, viewer });
}
