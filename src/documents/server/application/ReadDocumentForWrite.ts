import type { Authorizer, DenyReason } from "../../../authorization/server";
import { Subject } from "../../../authorization/server";
import type { Document } from "../domain/Document";
import { authorizeDocumentWrite } from "./access/documentAccess";
import type { GetDocument } from "./GetDocument";

export interface ReadDocumentForWriteInput {
  nanobookId: string;
  path: string;
  /** Quien va a escribir: el usuario de la sesión o el actor del caso de uso. */
  actorId: string;
}

/**
 * - `writable`: el actor puede escribir el documento; se entrega completo.
 * - `not-found`: puede escribir en esa ruta pero no hay documento.
 * - `denied`: no puede escribirlo; `reason` permite al borde elegir la respuesta.
 */
export type ReadDocumentForWriteResult =
  | { kind: "writable"; document: Document }
  | { kind: "not-found" }
  | { kind: "denied"; reason: DenyReason };

/**
 * Lee un documento para modificarlo (páginas de edición, otros módulos que lo reescriben). Pregunta
 * `write` antes de leer: solo quien puede escribir recibe el documento completo o sabe si existe.
 * Puede lanzar `AccessCheckFailedError`.
 */
export class ReadDocumentForWrite {
  constructor(
    private readonly getDocument: Pick<GetDocument, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute({ nanobookId, path, actorId }: ReadDocumentForWriteInput): Promise<ReadDocumentForWriteResult> {
    const denied = await authorizeDocumentWrite(this.authorizer, Subject.of(actorId), nanobookId, path);
    if (denied) return { kind: "denied", reason: denied };

    const document = await this.getDocument.execute(nanobookId, path);
    return document ? { kind: "writable", document } : { kind: "not-found" };
  }
}
