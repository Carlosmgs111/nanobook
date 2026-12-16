import { Result } from "../../../shared/domain/Result";
import type { SerializedEntry } from "../domain/model/StagedDocument";
import type { EditionStorageError } from "../domain/errors";
import type { DocumentStorage } from "../domain/ports/DocumentStorage";

/** El borrador que se está editando, para que los diálogos de la edición muestren sus valores actuales. */
export class GetStagedDocument {
  constructor(private storage: DocumentStorage) {}

  execute(documentId: string): Result<EditionStorageError, SerializedEntry | null> {
    return this.storage.loadStagedDocument(documentId);
  }
}
