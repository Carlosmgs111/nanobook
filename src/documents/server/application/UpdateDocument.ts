import type { Authorizer } from "../../../authorization/server";
import { Result } from "../../../shared/domain/Result";
import type { EventBus } from "../../../shared/domain/bus/EventBus";
import type { EventBusError } from "../../../shared/domain/bus/errors";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import type { LayoutValidator } from "../domain/ports/LayoutValidator";
import { checkLayout } from "./layout/checkLayout";
import { DocumentLayout, type LayoutDeclaration } from "../domain/layout/DocumentLayout";
import type { DocumentInput } from "./dto/DocumentInput";
import { DocumentUpdated } from "../domain/events/DocumentUpdated";
import {
  DocumentNotFoundError,
  DocumentAlreadyExistsError,
  InvalidDocumentIdError,
  InvalidDocumentError,
  type InvalidDocumentLayoutError,
  type DocumentServiceError,
  type DocumentRepositoryError,
  type DocumentParseError,
} from "../domain/errors";
import { Document } from "../domain/Document";
import { publishAll } from "./publishAll";
import { requireDocumentWrite, type DocumentWriteAccessError } from "./access/documentAccess";

export type UpdateDocumentError =
  | DocumentWriteAccessError
  | DocumentServiceError
  | DocumentRepositoryError
  | DocumentParseError
  | EventBusError;

/** Igualdad profunda de declaraciones, sin depender del orden de las claves de los props. */
function sameDeclaration(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameDeclaration(item, b[i]));
  }
  if (typeof a === "object" && typeof b === "object" && a !== null && b !== null) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return (
      keysA.length === keysB.length &&
      keysA.every((key) => Object.hasOwn(b, key) && sameDeclaration((a as never)[key], (b as never)[key]))
    );
  }
  return false;
}

export class UpdateDocument {
  constructor(
    private contentRepository: ContentRepository,
    private eventBus: EventBus,
    private authorizer: Authorizer,
    /** Sin registro de piezas (pruebas) todo layout bien formado es válido. */
    private validateLayout: LayoutValidator = () => [],
  ) {}

  async execute(
    nanobookId: string,
    input: DocumentInput,
    actorId: string,
  ): Promise<Result<UpdateDocumentError, Document>> {
    const writable = await requireDocumentWrite(this.authorizer, nanobookId, actorId, input.id ?? "");
    if (!writable.isSuccess) return Result.fail(writable.getError());

    const documentId = input.id;
    if (!documentId) return Result.fail(new InvalidDocumentIdError(""));

    const found = await this.contentRepository.getById(nanobookId, documentId);
    if (!found.isSuccess) return Result.fail(found.getError());
    const existing = found.getValue();
    if (!existing) return Result.fail(new DocumentNotFoundError(documentId));

    const existingMetadata = existing.getMetadata();
    const layout = this.resolveLayout(input.layout, existingMetadata.layout);
    if (!layout.isSuccess) return Result.fail(layout.getError());
    const updatedResult = Document.create(
      input.path,
      {
        title: input.title,
        description: input.description,
        cover: input.cover,
        tags: input.tags,
        draft: input.draft,
        position: input.position,
        layout: layout.getValue(),
        // Identidad, auditoría y protección son del servidor: el cliente no las cambia.
        id: documentId,
        author: existingMetadata.author,
        ownerId: existingMetadata.ownerId,
        secured: existingMetadata.secured,
        createdAt: existingMetadata.createdAt,
        updatedAt: new Date(),
      },
      input.content,
      undefined,
      undefined,
      documentId,
      existing.getRevision(),
    );
    if (!updatedResult.isSuccess) return Result.fail(updatedResult.getError());
    const updated = updatedResult.getValue();

    const moveSet = await this.buildMoveSet(nanobookId, existing, updated);
    if (!moveSet.isSuccess) return Result.fail(moveSet.getError());
    const documents = moveSet.getValue();

    // Solo el documento editado (el primero) lleva la revisión que el cliente conocía.
    const saved = await this.contentRepository.updateMany(
      nanobookId,
      documents.map((document, index) => ({
        document,
        expectedRevision: index === 0 ? input.expectedRevision : undefined,
      })),
    );
    if (!saved.isSuccess) return Result.fail(saved.getError());

    const published = await publishAll(
      this.eventBus,
      documents.map((document) => new DocumentUpdated(document.getDocumentId().getValue(), nanobookId)),
    );
    if (!published.isSuccess) return Result.fail(published.getError());

    return documents[0].withRevision(documents[0].getRevision() + 1);
  }

  /**
   * Un layout igual al guardado se conserva sin validarlo: el editor lo devuelve siempre, y si nombra una
   * pieza retirada del registro no debe impedir guardar el resto de la edición. Cualquier cambio se valida.
   */
  private resolveLayout(
    requested: unknown,
    stored: LayoutDeclaration | undefined,
  ): Result<InvalidDocumentLayoutError, LayoutDeclaration | undefined> {
    if (requested === undefined) return Result.ok(stored);
    const parsed = DocumentLayout.parse(requested);
    if (parsed.isSuccess) {
      const storedParsed = DocumentLayout.parse(stored);
      const unchanged =
        storedParsed.isSuccess &&
        sameDeclaration(parsed.getValue().toDeclaration(), storedParsed.getValue().toDeclaration());
      if (unchanged) return Result.ok(stored);
    }
    return checkLayout(requested, this.validateLayout);
  }

  /** Renombrar un índice arrastra a todos sus descendientes; cualquier otro cambio afecta solo al documento. */
  private async buildMoveSet(
    nanobookId: string,
    existing: Document,
    updated: Document,
  ): Promise<Result<UpdateDocumentError, Document[]>> {
    const pathChanged = existing.getPath() !== updated.getPath();
    if (!pathChanged || !existing.isIndex() || !updated.isIndex()) {
      return Result.ok([updated]);
    }

    const listed = await this.contentRepository.list(nanobookId);
    if (!listed.isSuccess) return Result.fail(listed.getError());

    const oldPublicPath = existing.getPublicPath();
    const newPublicPath = updated.getPublicPath();
    if (newPublicPath.startsWith(`${oldPublicPath}/`)) {
      return Result.fail(
        new InvalidDocumentError(
          existing.getDocumentId().getValue(),
          "un directorio no puede moverse dentro de sí mismo",
        ),
      );
    }
    const documents = listed.getValue();
    const descendants = documents.filter((document) =>
      document.getPublicPath().startsWith(`${oldPublicPath}/`),
    );

    const moveSet: Document[] = [updated];
    for (const descendant of descendants) {
      const nextPath = `${newPublicPath}${descendant.getPath().slice(oldPublicPath.length)}`;
      const moved = descendant.moveTo(nextPath);
      if (!moved.isSuccess) return Result.fail(moved.getError());
      moveSet.push(moved.getValue());
    }

    const movingIds = new Set([existing, ...descendants].map((document) => document.getDocumentId().getValue()));
    const targetPaths = new Set(moveSet.map((document) => document.getPath()));
    const collision = documents.find(
      (document) => !movingIds.has(document.getDocumentId().getValue()) && targetPaths.has(document.getPath()),
    );
    if (collision) return Result.fail(new DocumentAlreadyExistsError(collision.getPath()));

    return Result.ok(moveSet);
  }
}
