import type { AccessCheckFailedError, AccessDeniedError } from "../../../authorization/server";
import { Result } from "../../../shared/domain/Result";
import type { Cell } from "../../shared/sheet";
import {
  SheetDocumentNotFoundError,
  type InvalidSheetError,
  type SheetNotFoundError,
  type SheetRevisionConflictError,
  type SheetWriteError,
} from "../domain/errors";
import type { SpreadsheetDocuments } from "../domain/ports/SpreadsheetDocuments";
import { replaceSheetCells } from "../domain/replaceSheetCells";

export interface SaveSpreadsheetCommand {
  nanobookId: string;
  documentPath: string;
  /** Las filas tal como las cargó el lector: identifican la hoja dentro del documento. */
  original: readonly (readonly Cell[])[];
  next: readonly (readonly Cell[])[];
  actorId: string;
}

export type SaveSpreadsheetError =
  | AccessDeniedError
  | AccessCheckFailedError
  | SheetDocumentNotFoundError
  | SheetNotFoundError
  | InvalidSheetError
  | SheetRevisionConflictError
  | SheetWriteError;

/**
 * Guarda en el documento las celdas editadas de una hoja. No autoriza por su cuenta: el documento es de
 * `documents`, que exige escribirlo al entregarlo (`read`) y al guardarlo (`write`).
 */
export class SaveSpreadsheet {
  constructor(private readonly documents: SpreadsheetDocuments) {}

  async execute({ nanobookId, documentPath, original, next, actorId }: SaveSpreadsheetCommand): Promise<Result<SaveSpreadsheetError, void>> {
    const read = await this.documents.read(nanobookId, documentPath, actorId);
    if (!read.isSuccess) return Result.fail(read.getError());
    const document = read.getValue();
    if (!document) return Result.fail(new SheetDocumentNotFoundError(documentPath));

    const replaced = replaceSheetCells(document.content, original, next);
    if (!replaced.isSuccess) return Result.fail(replaced.getError());
    // Sin cambios no hay nada que guardar: evita subir la revisión y publicar DocumentUpdated en balde.
    if (replaced.getValue() === document.content) return Result.ok();

    return this.documents.write(nanobookId, { ...document, content: replaced.getValue() }, actorId);
  }
}
