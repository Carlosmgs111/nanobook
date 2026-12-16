import { Result } from "../../../shared/domain/Result";
import type { SerializedEntry } from "../domain/model/StagedDocument";
import type { EditionStorageError } from "../domain/errors";
import type { DocumentStorage } from "../domain/ports/DocumentStorage";

export class HandleEditorChange {
  constructor(private storage: DocumentStorage) {}

  /**
   * El editor solo toca el cuerpo: los ajustes del documento (título, etiquetas, layout…) viven en el
   * borrador y los cambia `UpdateDocumentSettings`. Por eso se parte del borrador guardado y no de la base
   * con la que se abrió el editor, que no conoce esos ajustes.
   */
  execute(
    base: SerializedEntry,
    content: string
  ): Result<EditionStorageError, SerializedEntry> {
    const documentId = base.documentId;
    const loadResult = this.storage.loadStagedDocument(documentId);
    if (!loadResult.isSuccess) return Result.fail(loadResult.getError());

    const staged: SerializedEntry = { ...(loadResult.getValue() ?? base), content };
    const saveResult = this.storage.saveStagedDocument(documentId, staged);
    if (!saveResult.isSuccess) return Result.fail(saveResult.getError());

    const clearConfirmationResult = this.storage.clearConfirmedDocument(documentId);
    if (!clearConfirmationResult.isSuccess) {
      return Result.fail(clearConfirmationResult.getError());
    }

    return Result.ok(staged);
  }
}
