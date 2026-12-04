import {
  Subject,
  type AccessCheckFailedError,
  type AccessDeniedError,
  type AccessRequest,
  type Authorizer,
  type DenyReason,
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
 * - `open`: el documento no está protegido y el lector puede leer el nanobook.
 * - `protected`: está protegido y el lector supera la protección.
 * - `challenge`: el lector puede superarla presentando una contraseña.
 * - `denied`: no puede leerlo; `reason` permite al borde elegir la respuesta.
 */
export type DocumentReadAccess =
  | { kind: "open" | "protected" | "challenge" }
  | { kind: "denied"; reason: DenyReason };

/**
 * Decide la lectura de un documento con una sola pregunta al `Authorizer` (`read` sobre el
 * documento): la política del nanobook decide si el lector puede leer el libro y la de contraseña,
 * si el documento protegido exige desafío. Puede lanzar `AccessCheckFailedError`.
 */
export async function authorizeDocumentRead(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
  document: Document,
): Promise<DocumentReadAccess> {
  const decision = await authorizer.authorize({
    subject,
    action: "read",
    resource: documentResource(nanobookId, document),
  });
  if (decision.effect === "allow") {
    return { kind: document.getMetadata().secured === true ? "protected" : "open" };
  }
  return decision.effect === "challenge" ? { kind: "challenge" } : { kind: "denied", reason: decision.reason };
}

/**
 * Recurso de colección: «los documentos de este nanobook». documents pregunta por lo suyo y la regla
 * del contenedor (dueño y visibilidad del nanobook) llega sola por la política que nanobooks registra
 * sobre `document`. La colección no tiene contenido propio: la política de contraseña se abstiene.
 * `collection` solo lo fija este código de servidor; `documentResource` nunca lo incluye.
 */
export function documentsResource(nanobookId: string): Resource {
  return { type: "document", id: `${nanobookId}/*`, nanobookId, attributes: { collection: true } };
}

/** `null` si la decisión concede; si no, el motivo (`forbidden` cuando no es una denegación explícita). */
async function denialOf(authorizer: Authorizer, request: AccessRequest): Promise<DenyReason | null> {
  const decision = await authorizer.authorize(request);
  if (decision.effect === "allow") return null;
  return decision.effect === "deny" ? decision.reason : "forbidden";
}

/** Lectura de los documentos del nanobook: `null` si se concede. Puede lanzar `AccessCheckFailedError`. */
export function authorizeDocumentsRead(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
): Promise<DenyReason | null> {
  return denialOf(authorizer, { subject, action: "read", resource: documentsResource(nanobookId) });
}

/** Escritura sobre los documentos del nanobook: `null` si se concede. Puede lanzar `AccessCheckFailedError`. */
export function authorizeDocumentsWrite(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
): Promise<DenyReason | null> {
  return denialOf(authorizer, { subject, action: "write", resource: documentsResource(nanobookId) });
}

/**
 * Escritura sobre un documento concreto (páginas de edición): el mismo recurso que
 * `requireDocumentWrite`, pero devolviendo el motivo. `null` si se concede.
 */
export function authorizeDocumentWrite(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
  documentRef: string,
): Promise<DenyReason | null> {
  return denialOf(authorizer, {
    subject,
    action: "write",
    resource: { type: "document", id: documentRef, nanobookId },
  });
}

/**
 * Cuánto ve un lector del conjunto de documentos de un nanobook:
 * - `full`: todo; puede escribir sus documentos.
 * - `restricted`: puede leer sus documentos; los protegidos salen redactados (`Document.redacted()`).
 * - `denied`: no puede leer sus documentos; no ve ninguno.
 */
export type DocumentsVisibility = "full" | "restricted" | "denied";

/**
 * Decide la visibilidad del conjunto: quien escribe sus documentos ve todo; quien solo los lee,
 * los protegidos redactados; el resto, nada. Puede lanzar `AccessCheckFailedError`.
 */
export async function authorizeDocumentsVisibility(
  authorizer: Authorizer,
  subject: Subject,
  nanobookId: string,
): Promise<DocumentsVisibility> {
  if ((await authorizeDocumentsWrite(authorizer, subject, nanobookId)) === null) return "full";
  return (await authorizeDocumentsRead(authorizer, subject, nanobookId)) === null ? "restricted" : "denied";
}
