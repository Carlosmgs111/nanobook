import { accessDeniedPageResponse } from "../../../../authorization/server";
import type { Reading } from "../../application/Reading";
import type { Nanobook } from "../../domain/Nanobook";

export interface ResolvedNanobookRoute<User> {
  nanobook: Nanobook;
  /** El usuario de la sesión en escritura; `null` en lectura, donde la sesión no se lee aquí. */
  user: User | null;
}

/**
 * Resuelve el nanobook de una página por su slug, o la respuesta de error. No autoriza: el acceso lo
 * decide el módulo dueño de lo que la página muestra (`documentModule.resolveDocumentRoute` /
 * `resolveWriteRoute`). La página debe llamarla en su frontmatter, antes de renderizar. Sus errores
 * son las respuestas neutras de `authorization`, las mismas que da documents al denegar.
 */
export class NanobookRouteGuard {
  constructor(private readonly getNanobookBySlug: Reading["getNanobookBySlug"]) {}

  resolve = async <User extends { id: string }>(
    slug: string | undefined,
    permission: "read" | "write",
    resolveSession: () => Promise<User | null>,
  ): Promise<ResolvedNanobookRoute<User> | Response> => {
    if (!slug) return accessDeniedPageResponse("not-found");

    // En escritura se exige sesión antes de consultar el slug, para no revelar su existencia.
    let user: User | null = null;
    if (permission === "write") {
      user = await resolveSession();
      if (!user) return accessDeniedPageResponse("unauthenticated");
    }

    const result = await this.getNanobookBySlug(slug);
    if (!result.isSuccess) throw result.getError();
    const nanobook = result.getValue();
    if (!nanobook) return accessDeniedPageResponse("not-found");

    return { nanobook, user };
  };
}
