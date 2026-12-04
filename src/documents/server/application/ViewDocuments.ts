import type { Authorizer, Subject } from "../../../authorization/server";
import type { Document } from "../domain/Document";
import { authorizeDocumentsVisibility, type DocumentsVisibility } from "./access/documentAccess";
import type { GetAllDocuments } from "./GetAllDocuments";

/**
 * Los documentos de un nanobook tal como puede verlos un lector. `visibility` y `list` viajan juntos:
 * solo documents fabrica una vista, así que nadie puede pedir el nivel `full` sin tener permiso.
 * `visibility` identifica qué contiene `list()` (sirve, por ejemplo, como clave de caché) y `list()`
 * carga los documentos solo cuando se llama.
 */
export interface DocumentsView {
  readonly visibility: DocumentsVisibility;
  list(): Promise<Document[]>;
}

/**
 * Capacidad de lectura del conjunto de documentos para otros módulos (p. ej. navigation): documents
 * decide qué ve el lector y redacta los protegidos; el consumidor no conoce la protección.
 *
 * Contrato de seguridad: no autoriza la lectura del nanobook; quien llama debe haberla autorizado
 * (las rutas con `nanobookModule.resolveRoute`). Puede lanzar `AccessCheckFailedError`.
 */
export class ViewDocuments {
  constructor(
    private readonly getAllDocuments: Pick<GetAllDocuments, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute(nanobookId: string, viewer: Subject): Promise<DocumentsView> {
    const visibility = await authorizeDocumentsVisibility(this.authorizer, viewer, nanobookId);
    return {
      visibility,
      list: async () => {
        const documents = await this.getAllDocuments.execute(nanobookId);
        if (visibility === "full") return documents;
        return documents.map((document) =>
          document.getMetadata().secured === true ? document.redacted() : document,
        );
      },
    };
  }
}
