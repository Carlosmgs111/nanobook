import {
  Subject,
  type AccessCheckFailedError,
  type AccessDeniedError,
  type Authorizer,
  type Resource,
} from "../../../../authorization/server";
import type { Result } from "../../../../shared/domain/Result";
import type { Document } from "../../domain/Document";

/**
 * Guardas de acceso de los documentos: el único sitio donde los casos de uso traducen sus
 * operaciones a peticiones del `Authorizer`.
 */

export type DocumentWriteAccessError = AccessDeniedError | AccessCheckFailedError;

/** Exige permiso de escritura sobre el nanobook antes de mutar cualquiera de sus documentos. */
export function requireDocumentWrite(
  authorizer: Authorizer,
  nanobookId: string,
  actorId: string,
  documentRef: string,
): Promise<Result<DocumentWriteAccessError, void>> {
  return authorizer.require({
    subject: Subject.of(actorId),
    action: "write",
    resource: { type: "document", id: documentRef, nanobookId },
  });
}

/** Los eslabones protegidos de una cadena, sin repetir. */
export function securedDocuments(documents: Array<Document | null | undefined>): Document[] {
  const seen = new Set<string>();
  const secured: Document[] = [];
  for (const document of documents) {
    if (!document || document.getMetadata().secured !== true) continue;
    const id = document.getDocumentId().getValue();
    if (seen.has(id)) continue;
    seen.add(id);
    secured.push(document);
  }
  return secured;
}

/**
 * Única forma de construir el recurso de lectura de un documento. Calcula en el servidor la
 * cadena de enlaces protegidos (el documento almacenado y, si difiere, el resuelto), de modo que
 * ningún llamador puede olvidar el destino de un proxy.
 */
export function documentResource(nanobookId: string, raw: Document, resolved: Document = raw): Resource {
  return {
    type: "document",
    id: raw.getDocumentId().getValue(),
    nanobookId,
    attributes: {
      securedIds: securedDocuments([raw, resolved]).map((document) => document.getDocumentId().getValue()),
    },
  };
}

/**
 * - `open`: ningún eslabón protegido; no se consulta al `Authorizer`.
 * - `protected`: hay eslabones protegidos y el lector los supera.
 * - `challenge`: el lector puede superarlos presentando una contraseña.
 * - `denied`: no puede leerlo.
 */
export type DocumentReadAccess = "open" | "protected" | "challenge" | "denied";

/**
 * Decide la lectura de un documento (almacenado y resuelto). No autoriza el acceso al nanobook
 * para los documentos abiertos: eso lo hace el llamador. Puede lanzar `AccessCheckFailedError`.
 */
export async function authorizeDocumentRead(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
  raw: Document,
  resolved: Document,
): Promise<DocumentReadAccess> {
  if (securedDocuments([raw, resolved]).length === 0) return "open";

  const decision = await authorizer.authorize({
    subject,
    action: "read",
    resource: documentResource(nanobookId, raw, resolved),
  });
  if (decision.effect === "allow") return "protected";
  return decision.effect === "challenge" ? "challenge" : "denied";
}
