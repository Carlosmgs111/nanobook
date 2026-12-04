import type { Authorizer, Subject } from "../../../authorization/server";
import { authorizeDocumentsWrite } from "./access/documentAccess";

/**
 * ¿Puede este lector escribir los documentos del nanobook? Para la presentación (mostrar o no las
 * acciones de edición); cada escritura vuelve a autorizarse en su caso de uso.
 * Puede lanzar `AccessCheckFailedError`.
 */
export class CanWriteDocuments {
  constructor(private readonly authorizer: Authorizer) {}

  async execute(nanobookId: string, viewer: Subject): Promise<boolean> {
    return (await authorizeDocumentsWrite(this.authorizer, viewer, nanobookId)) === null;
  }
}
