import { Subject, type Authorizer, type DenyReason } from "../../../authorization/server";
import type { Document } from "../domain/Document";
import { authorizeDocumentRead, authorizeDocumentsRead } from "./access/documentAccess";
import type { GetAllDocuments } from "./GetAllDocuments";

export type ListReadableDocumentsResult =
  | { kind: "listed"; documents: Document[] }
  /** El lector no puede leer el nanobook. */
  | { kind: "denied"; reason: DenyReason };

/**
 * Lista los documentos para un lector sin desafío posible (un agente): autoriza la lectura del
 * nanobook y los protegidos salen redactados salvo para escritores. Solo los documentos protegidos
 * vuelven a pasar por el `Authorizer`. Puede lanzar `AccessCheckFailedError`.
 */
export class ListReadableDocuments {
  constructor(
    private readonly getAllDocuments: Pick<GetAllDocuments, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute(nanobookId: string, { userId }: { userId: string | undefined }): Promise<ListReadableDocumentsResult> {
    const subject = Subject.of(userId);
    const denied = await authorizeDocumentsRead(this.authorizer, subject, nanobookId);
    if (denied) return { kind: "denied", reason: denied };

    const documents = await this.getAllDocuments.execute(nanobookId);
    const readable = await Promise.all(
      documents.map(async (document): Promise<Document | null> => {
        if (document.getMetadata().secured !== true) return document;
        const access = await authorizeDocumentRead(this.authorizer, subject, nanobookId, document);
        if (access.kind === "protected") return document;
        return access.kind === "challenge" ? document.redacted() : null;
      }),
    );
    return { kind: "listed", documents: readable.filter((document): document is Document => document !== null) };
  }
}
