import { Result } from "../../../shared/domain/Result";
import type { LayoutDeclaration } from "../../server";
import type { SerializedEntry } from "../domain/model/StagedDocument";
import type { EditionStorageError } from "../domain/errors";
import type { DocumentStorage } from "../domain/ports/DocumentStorage";

/** Lo que el autor ajusta de un documento fuera de su cuerpo. */
export interface DocumentSettings {
  title: string;
  description: string;
  tags: readonly string[];
  cover?: string;
  draft: boolean;
  layout?: LayoutDeclaration;
}

export type UpdateDocumentSettingsError = EditionStorageError | Error;

/** Aplica los ajustes al borrador; se guardan en el servidor con el resto del borrador, al guardar. */
export class UpdateDocumentSettings {
  constructor(private storage: DocumentStorage) {}

  execute(
    documentId: string,
    settings: DocumentSettings
  ): Result<UpdateDocumentSettingsError, SerializedEntry> {
    const title = settings.title.trim();
    if (!title) return Result.fail(new Error("El título no puede estar vacío"));

    const loadResult = this.storage.loadStagedDocument(documentId);
    if (!loadResult.isSuccess) return Result.fail(loadResult.getError());
    const staged = loadResult.getValue();
    if (!staged) return Result.fail(new Error("Staged document not found"));

    const description = settings.description.trim();
    const tags = [...new Set(settings.tags.map((tag) => tag.trim()).filter(Boolean))];
    const cover = settings.cover?.trim() || undefined;
    const updated: SerializedEntry = {
      ...staged,
      title,
      description,
      metadata: {
        ...staged.metadata,
        title,
        description,
        tags,
        cover,
        draft: settings.draft,
        layout: settings.layout,
      },
    };

    const saveResult = this.storage.saveStagedDocument(documentId, updated);
    if (!saveResult.isSuccess) return Result.fail(saveResult.getError());
    const clearResult = this.storage.clearConfirmedDocument(documentId);
    if (!clearResult.isSuccess) return Result.fail(clearResult.getError());
    return Result.ok(updated);
  }
}
