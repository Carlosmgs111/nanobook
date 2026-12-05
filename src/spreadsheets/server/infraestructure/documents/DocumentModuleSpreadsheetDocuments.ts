import {
  AccessCheckFailedError,
  AccessDeniedError,
} from "../../../../authorization/server";
import {
  DocumentRevisionConflictError,
  type DocumentModule,
} from "../../../../documents/server";
import { Result } from "../../../../shared/domain/Result";
import {
  SheetRevisionConflictError,
  SheetWriteError,
} from "../../domain/errors";
import type {
  SheetDocument,
  SheetReadFailure,
  SheetWriteFailure,
  SpreadsheetDocuments,
} from "../../domain/ports/SpreadsheetDocuments";

/** Adaptador del puerto sobre las capacidades de lectura y escritura que ya expone `documents`. */
export class DocumentModuleSpreadsheetDocuments
  implements SpreadsheetDocuments
{
  constructor(
    private readonly documents: Pick<
      DocumentModule,
      "readDocumentForWrite" | "updateDocument"
    >
  ) {}

  async read(
    nanobookId: string,
    documentPath: string,
    actorId: string
  ): Promise<Result<SheetReadFailure, SheetDocument | null>> {
    let read;
    try {
      read = await this.documents.readDocumentForWrite.execute({
        nanobookId,
        path: documentPath,
        actorId,
      });
    } catch (error) {
      if (error instanceof AccessCheckFailedError) return Result.fail(error);
      throw error;
    }
    if (read.kind === "denied")
      return Result.fail(
        new AccessDeniedError({ effect: "deny", reason: read.reason })
      );
    if (read.kind === "not-found") return Result.ok(null);

    const { document } = read;
    const metadata = document.getMetadata();
    return Result.ok({
      id: document.getDocumentId().getValue(),
      path: document.getPath(),
      title: document.getTitle(),
      description: document.getDescription(),
      content: document.getContent(),
      revision: document.getRevision(),
      author: metadata.author,
      cover: metadata.cover,
      tags: metadata.tags,
      draft: metadata.draft,
      position: document.getPosition(),
    });
  }

  async write(
    nanobookId: string,
    document: SheetDocument,
    actorId: string
  ): Promise<Result<SheetWriteFailure, void>> {
    const { revision, ...fields } = document;
    const result = await this.documents.updateDocument.execute(
      nanobookId,
      { ...fields, expectedRevision: revision },
      actorId
    );
    if (result.isSuccess) return Result.ok();

    const error = result.getError();
    if (
      error instanceof AccessDeniedError ||
      error instanceof AccessCheckFailedError
    )
      return Result.fail(error);
    if (error instanceof DocumentRevisionConflictError)
      return Result.fail(new SheetRevisionConflictError());
    return Result.fail(new SheetWriteError(error));
  }
}
