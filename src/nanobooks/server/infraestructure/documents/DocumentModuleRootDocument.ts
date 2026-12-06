import { Result } from "../../../../shared/domain/Result";
import { DocumentAlreadyExistsError, type DocumentModule } from "../../../../documents/server";
import type { Nanobook } from "../../domain/Nanobook";
import type { NanobookRootDocument } from "../../domain/ports/NanobookRootDocument";

/**
 * Aprovisiona el documento raíz a través de `createDocument`, que autoriza la escritura en nombre del
 * dueño y comprueba si ya existe. Que ya exista es éxito: `CreateNanobook` puede reintentarse.
 */
export class DocumentModuleRootDocument implements NanobookRootDocument {
  constructor(private readonly documentModule: Pick<DocumentModule, "createDocument">) {}

  async ensure(nanobook: Nanobook): Promise<Result<Error, void>> {
    try {
      const created = await this.documentModule.createDocument.execute(
        nanobook.getId(),
        {
          id: `root-${nanobook.getId()}`,
          path: "index",
          title: nanobook.getName(),
          description: nanobook.getName(),
          // El índice raíz declara la lista de sus documentos (bloque `index-list` de navigation); el
          // título ya lo pinta la página.
          content: "```index-list\n```\n",
          author: nanobook.getOwnerId(),
        },
        nanobook.getOwnerId(),
      );
      if (created.isSuccess || created.getError() instanceof DocumentAlreadyExistsError) return Result.ok();
      return Result.fail(created.getError());
    } catch (error) {
      return Result.fail(toError(error));
    }
  }
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
