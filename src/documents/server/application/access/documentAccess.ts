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

/** Única forma de construir el recurso de lectura de un documento; `secured` se calcula en el servidor. */
export function documentResource(nanobookId: string, document: Document): Resource {
  return {
    type: "document",
    id: document.getDocumentId().getValue(),
    nanobookId,
    attributes: { secured: document.getMetadata().secured === true },
  };
}

/**
 * - `open`: el documento no está protegido; no se consulta al `Authorizer`.
 * - `protected`: está protegido y el lector supera la protección.
 * - `challenge`: el lector puede superarla presentando una contraseña.
 * - `denied`: no puede leerlo.
 */
export type DocumentReadAccess = "open" | "protected" | "challenge" | "denied";

/**
 * Decide la lectura de un documento. No autoriza el acceso al nanobook para los documentos
 * abiertos: eso lo hace el llamador. Puede lanzar `AccessCheckFailedError`.
 */
export async function authorizeDocumentRead(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
  document: Document,
): Promise<DocumentReadAccess> {
  if (document.getMetadata().secured !== true) return "open";

  const decision = await authorizer.authorize({
    subject,
    action: "read",
    resource: documentResource(nanobookId, document),
  });
  if (decision.effect === "allow") return "protected";
  return decision.effect === "challenge" ? "challenge" : "denied";
}

/**
 * Cuánto ve un lector del conjunto de documentos de un nanobook:
 * - `full`: todo; puede escribir sobre el nanobook.
 * - `restricted`: los protegidos salen redactados (`Document.redacted()`).
 */
export type DocumentsVisibility = "full" | "restricted";

/**
 * Decide la visibilidad del conjunto: quien escribe sobre el nanobook ve todo; el resto, redactado.
 * No autoriza la lectura del nanobook: eso lo hace el llamador. Puede lanzar `AccessCheckFailedError`.
 */
export async function authorizeDocumentsVisibility(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
): Promise<DocumentsVisibility> {
  const decision = await authorizer.authorize({
    subject,
    action: "write",
    resource: { type: "nanobook", id: nanobookId },
  });
  return decision.effect === "allow" ? "full" : "restricted";
}
