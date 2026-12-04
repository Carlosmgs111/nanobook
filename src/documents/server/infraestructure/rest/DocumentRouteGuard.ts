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
  /** Solo se invoca si el documento está protegido, para no leer la sesión en lecturas públicas. */
  userId(): Promise<string | undefined>;
}

export interface ResolvedDocumentRoute {
  /** El documento, o el almacenado redactado si hay desafío. */
  document: Document;
  /** El lector debe superar el desafío de contraseña antes de ver contenido. */
  challenged: boolean;
}

/**
 * Lectura de un documento para su página: lee el grant de la cookie, aplica la protección y fija el
 * status y las cabeceras en `response`. Devuelve un `Response` si no hay documento que mostrar.
 * La página debe llamarla en su frontmatter: después, Astro ya ha creado la respuesta.
 */
export class DocumentRouteGuard {
  constructor(private readonly readDocument: Pick<ReadDocument, "execute">) {}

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
    if (read.kind === "not-found") return new Response("Document not found", { status: 404 });

    // La página depende del lector (acciones de edición, desafío), así que nunca se cachea.
    response.headers.set("Cache-Control", "no-store");
    const challenged = read.kind === "challenge";
    if (challenged) response.status = 401;
    // El contenido protegido nunca se indexa, se muestre o solo se desafíe.
    if (challenged || read.via !== "open") response.headers.set("X-Robots-Tag", "noindex, nofollow");

    return { document: read.document, challenged };
  };
}
