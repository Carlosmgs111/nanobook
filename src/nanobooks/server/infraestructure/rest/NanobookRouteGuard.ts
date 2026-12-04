import { Subject, type Authorizer } from "../../../../authorization/server";
import type { Reading } from "../../application/Reading";
import type { Nanobook } from "../../domain/Nanobook";

export interface ResolvedNanobookRoute<User> {
  nanobook: Nanobook;
  user: User | null;
}

const BODIES = {
  401: "Autenticación requerida",
  403: "No tienes permiso de edición sobre el nanobook",
  404: "Nanobook not found",
} as const;

/**
 * Guarda de acceso de las páginas de un nanobook: devuelve el nanobook y el usuario, o la
 * respuesta de error. La página debe llamarla en su frontmatter, antes de renderizar.
 */
export class NanobookRouteGuard {
  constructor(
    private readonly getNanobookBySlug: Reading["getNanobookBySlug"],
    private readonly authorizer: Authorizer,
  ) {}

  resolve = async <User extends { id: string }>(
    slug: string | undefined,
    permission: "read" | "write",
    resolveSession: () => Promise<User | null>,
  ): Promise<ResolvedNanobookRoute<User> | Response> => {
    if (!slug) return new Response(BODIES[404], { status: 404 });

    // En escritura se exige sesión antes de consultar el slug, para no revelar su existencia.
    let user: User | null = null;
    if (permission === "write") {
      user = await resolveSession();
      if (!user) return new Response(BODIES[401], { status: 401 });
    }

    const result = await this.getNanobookBySlug(slug);
    if (!result.isSuccess) throw result.getError();
    const nanobook = result.getValue();
    if (!nanobook) return new Response(BODIES[404], { status: 404 });

    if (permission === "read") {
      if (nanobook.getVisibility() === "public") return { nanobook, user: null };
      user = await resolveSession();
    }

    const decision = await this.authorizer.authorize({
      subject: Subject.of(user?.id),
      action: permission,
      resource: { type: "nanobook", id: nanobook.getId() },
    });
    if (decision.effect === "allow") return { nanobook, user };

    const status: keyof typeof BODIES =
      permission === "read" || decision.effect !== "deny"
        ? 404
        : ({ unauthenticated: 401, forbidden: 403, "not-found": 404 } as const)[decision.reason];
    return new Response(BODIES[status], { status });
  };
}
