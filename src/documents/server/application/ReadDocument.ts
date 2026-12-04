import { Subject, type Authorizer, type DenyReason } from "../../../authorization/server";
import type { Document } from "../domain/Document";
import { authorizeDocumentRead, authorizeDocumentsRead } from "./access/documentAccess";
import type { GetDocument } from "./GetDocument";

/** Quién lee: su identidad (si la hay) y la prueba de acceso que presenta. */
export interface DocumentViewer {
  /** Solo se invoca si alguna política la necesita (nanobook privado, documento protegido). */
  userId(): Promise<string | undefined>;
  /** Token presentado para un documento; cómo viaja (cookie) es asunto del llamador. */
  grantFor(documentId: string): string | undefined;
}

export interface ReadDocumentInput {
  nanobookId: string;
  path: string;
  viewer: DocumentViewer;
}

export type ReadDocumentResult =
  | { kind: "not-found" }
  /** El lector no puede leer el nanobook. */
  | { kind: "denied"; reason: DenyReason }
  /** `via` indica si el documento estaba abierto o protegido (y el lector superó la protección). */
  | { kind: "allowed"; document: Document; via: "open" | "protected" }
  /** `document` va redactado: sin cuerpo ni descripción. */
  | { kind: "challenge"; method: "password"; document: Document };

/**
 * Único punto de lectura de un documento: autoriza en una sola pregunta la lectura del nanobook y la
 * protección por contraseña. No se obtiene contenido sin poder leer el nanobook ni contenido protegido
 * sin superar el desafío, y quien no puede leer el nanobook no distingue un documento existente de
 * uno inexistente. Puede lanzar `AccessCheckFailedError`.
 */
export class ReadDocument {
  constructor(
    private readonly getDocument: Pick<GetDocument, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute({ nanobookId, path, viewer }: ReadDocumentInput): Promise<ReadDocumentResult> {
    const subject = Subject.of(viewer.userId, viewer.grantFor);
    const document = await this.getDocument.execute(nanobookId, path);
    if (!document) {
      // «No existe» también es información sobre el nanobook: solo la recibe quien puede leer sus
      // documentos. El resto obtiene la misma denegación que con un documento existente.
      const denied = await authorizeDocumentsRead(this.authorizer, subject, nanobookId);
      return denied ? { kind: "denied", reason: denied } : { kind: "not-found" };
    }

    const access = await authorizeDocumentRead(
      this.authorizer,
      subject,
      nanobookId,
      document,
    );
    if (access.kind === "open" || access.kind === "protected") {
      return { kind: "allowed", document, via: access.kind };
    }
    if (access.kind === "challenge") return { kind: "challenge", method: "password", document: document.redacted() };
    return { kind: "denied", reason: access.reason };
  }
}
