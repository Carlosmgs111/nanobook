import { Subject, type Authorizer } from "../../../authorization/server";
import type { Document } from "../domain/Document";
import { authorizeDocumentRead } from "./access/documentAccess";
import type { GetAllDocuments } from "./GetAllDocuments";

/**
 * Lista los documentos para un lector sin desafío posible (un agente): los protegidos salen redactados salvo para escritores.
 *
 * Contrato de seguridad: este caso de uso **no** autoriza el acceso al nanobook para los documentos
 * abiertos. Quien lo llama debe haber autorizado antes la lectura del nanobook (`resolveNanobookRoute`
 * en las páginas, `authorizer.require` en `ListDocumentsForActor`). Solo los documentos con enlaces
 * protegidos pasan por el `Authorizer`. Puede lanzar `AccessCheckFailedError`.
 */
export class ListReadableDocuments {
  constructor(
    private readonly getAllDocuments: Pick<GetAllDocuments, "executeChain">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute(nanobookId: string, { userId }: { userId: string | undefined }): Promise<Document[]> {
    const subject = Subject.of(userId);
    const chains = await this.getAllDocuments.executeChain(nanobookId);

    const readable = await Promise.all(
      chains.map(async ({ raw, resolved }): Promise<Document | null> => {
        const access = await authorizeDocumentRead(this.authorizer, subject, nanobookId, raw, resolved);
        if (access === "open" || access === "protected") return resolved;
        return access === "challenge" ? raw.redacted() : null;
      }),
    );
    return readable.filter((document): document is Document => document !== null);
  }
}
