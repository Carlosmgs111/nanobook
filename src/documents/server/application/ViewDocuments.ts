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

/** Quita los borradores y, de un índice borrador, todo lo que cuelga de él. */
function withoutDrafts(documents: Document[]): Document[] {
  const draftSections = documents
    .filter((document) => document.getMetadata().draft === true && document.isIndex())
    .map((document) => `${document.getPublicPath()}/`);
  return documents.filter(
    (document) =>
      document.getMetadata().draft !== true &&
      !draftSections.some((section) => document.getPublicPath().startsWith(section)),
  );
}

/**
 * Capacidad de lectura del conjunto de documentos para otros módulos (p. ej. navigation): documents
 * decide qué ve el lector y redacta los protegidos; el consumidor no conoce la protección.
 *
 * Los borradores (`draft`) son trabajo sin terminar: solo los ven quienes escriben el nanobook (vista
 * `full`); a los demás se les ocultan, y con un índice borrador, toda su sección (si no, sus
 * descendientes quedarían huérfanos en la navegación).
 *
 * Autoriza también la lectura del nanobook: a quien no puede leerlo le entrega una vista `denied`
 * vacía, venga de donde venga la llamada. Puede lanzar `AccessCheckFailedError`.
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
        if (visibility === "denied") return [];
        const documents = await this.getAllDocuments.execute(nanobookId);
        if (visibility === "full") return documents;
        return withoutDrafts(documents).map((document) =>
          document.getMetadata().secured === true ? document.redacted() : document,
        );
      },
    };
  }
}
