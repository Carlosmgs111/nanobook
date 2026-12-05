import { accessDeniedPageResponse, Subject, type Authorizer } from "../../../../authorization/server";
import { authorizeDocumentWrite } from "../../application/access/documentAccess";
import type { ReadDocument } from "../../application/ReadDocument";
import type { Document } from "../../domain/Document";
import { grantsFromCookieHeader } from "./GrantCookie";

/** La parte mutable de la respuesta de la página (`Astro.response`). */
export interface PageResponse {
  status: number;
  headers: Headers;
}

export interface ResolveDocumentRouteInput {
  nanobookId: string;
  /** Path del documento; sin path se lee `index`. */
  path: string | undefined;
  request: Request;
  response: PageResponse;
  /** Solo se invoca si una política la necesita (nanobook privado, documento protegido). */
  userId(): Promise<string | undefined>;
}

export interface ResolvedDocumentRoute {
  /** El documento, o el almacenado redactado si hay desafío. */
  document: Document;
  /** El lector debe superar el desafío de contraseña antes de ver contenido. */
  challenged: boolean;
}

export interface ResolveWriteRouteInput {
  nanobookId: string;
  /** Path del documento que se edita (o bajo el que se crea); sin path, `index`. */
  path: string | undefined;
  /** El usuario de la sesión; la ruta ya exigió que exista. */
  userId: string;
}

/**
 * Bordes HTTP de las páginas de documentos: documents autoriza y aquí solo se traduce la decisión a
 * status y cabeceras. Las páginas deben llamarlos en su frontmatter: después, Astro ya ha creado la
 * respuesta.
 */
export class DocumentRouteGuard {
  constructor(
    private readonly readDocument: Pick<ReadDocument, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  /**
   * Lectura de un documento para su página: lee el grant de la cookie, autoriza (nanobook y
   * contraseña) y fija status y cabeceras en `response`. Devuelve un `Response` si no hay documento
   * que mostrar. Una lectura denegada es siempre el 404 neutro de `authorization`, el mismo que da un
   * nanobook inexistente, para no revelar que existe.
   */
  resolve = async ({
    nanobookId,
    path,
    request,
    response,
    userId,
  }: ResolveDocumentRouteInput): Promise<ResolvedDocumentRoute | Response> => {
    const read = await this.readDocument.execute({
      nanobookId,
      path: path || "index",
      viewer: { userId, grantFor: grantsFromCookieHeader(request.headers.get("cookie")) },
    });
    if (read.kind === "denied") return accessDeniedPageResponse("not-found");
    if (read.kind === "not-found") return new Response("Document not found", { status: 404 });

    // La página depende del lector (acciones de edición, desafío), así que nunca se cachea.
    response.headers.set("Cache-Control", "no-store");
    const challenged = read.kind === "challenge";
    if (challenged) response.status = 401;
    // El contenido protegido nunca se indexa, se muestre o solo se desafíe.
    if (challenged || read.via !== "open") response.headers.set("X-Robots-Tag", "noindex, nofollow");

    return { document: read.document, challenged };
  };

  /** Páginas de edición (editar, nuevo, vista previa): exige escribir el documento. `null` si se concede. */
  resolveWrite = async ({ nanobookId, path, userId }: ResolveWriteRouteInput): Promise<Response | null> => {
    const denied = await authorizeDocumentWrite(this.authorizer, Subject.of(userId), nanobookId, path || "index");
    return denied ? accessDeniedPageResponse(denied) : null;
  };
}
