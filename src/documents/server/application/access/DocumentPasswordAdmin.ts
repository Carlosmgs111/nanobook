import type { Authorizer } from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import type { EventBus } from "../../../../shared/domain/bus/EventBus";
import type { EventBusError } from "../../../../shared/domain/bus/errors";
import type { DocumentAccessRepository, PasswordHasher } from "../../domain/access/ports";
import type { Document } from "../../domain/Document";
import { DocumentPath } from "../../domain/DocumentPath";
import {
  DocumentNotFoundError,
  InvalidDocumentPasswordError,
  type DocumentRepositoryError,
  type InvalidDocumentError,
  type InvalidDocumentIdError,
} from "../../domain/errors";
import { DocumentUpdated } from "../../domain/events/DocumentUpdated";
import type {
  ContentRepository,
  ContentRepositoryError,
  ContentRepositoryListError,
} from "../../domain/ports/ContentRepository";
import { requireDocumentWrite, type DocumentWriteAccessError } from "./documentAccess";

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export type DocumentAccessAdminError =
  | DocumentWriteAccessError
  | DocumentNotFoundError
  | InvalidDocumentPasswordError
  | DocumentRepositoryError
  | ContentRepositoryError
  | ContentRepositoryListError
  | InvalidDocumentIdError
  | InvalidDocumentError
  | EventBusError;

/** Fija o quita la contraseña de un documento; ambas exigen permiso de escritura sobre el nanobook. */
export class DocumentPasswordAdmin {
  constructor(
    private readonly contentRepository: ContentRepository,
    private readonly accessRepository: DocumentAccessRepository,
    private readonly hasher: PasswordHasher,
    private readonly eventBus: EventBus,
    private readonly authorizer: Authorizer,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async set(
    nanobookId: string,
    documentPath: string,
    password: string,
    actorId: string,
  ): Promise<Result<DocumentAccessAdminError, void>> {
    const loaded = await this.loadWritable(nanobookId, documentPath, actorId);
    if (!loaded.isSuccess) return Result.fail(loaded.getError());

    // Primero se autoriza; solo entonces se valida la contraseña.
    if (
      password.trim().length === 0 ||
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      return Result.fail(
        new InvalidDocumentPasswordError(
          `La contraseña debe tener entre ${MIN_PASSWORD_LENGTH} y ${MAX_PASSWORD_LENGTH} caracteres`,
        ),
      );
    }

    return this.protect(nanobookId, loaded.getValue(), await this.hasher.hash(password));
  }

  async clear(
    nanobookId: string,
    documentPath: string,
    actorId: string,
  ): Promise<Result<DocumentAccessAdminError, void>> {
    const loaded = await this.loadWritable(nanobookId, documentPath, actorId);
    if (!loaded.isSuccess) return Result.fail(loaded.getError());
    if (loaded.getValue().getMetadata().secured !== true) return Result.ok();

    return this.protect(nanobookId, loaded.getValue(), null);
  }

  private async loadWritable(
    nanobookId: string,
    documentPath: string,
    actorId: string,
  ): Promise<Result<DocumentAccessAdminError, Document>> {
    const writable = await requireDocumentWrite(this.authorizer, nanobookId, actorId, documentPath);
    if (!writable.isSuccess) return Result.fail(writable.getError());

    const pathResult = DocumentPath.create(documentPath);
    if (!pathResult.isSuccess) return Result.fail(new DocumentNotFoundError(documentPath));

    const found = await this.contentRepository.getByPublicPath(nanobookId, pathResult.getValue().getPublicValue());
    if (!found.isSuccess) return Result.fail(found.getError());

    const document = found.getValue();
    if (!document) return Result.fail(new DocumentNotFoundError(documentPath));
    return Result.ok(document);
  }

  /** `passwordHash` nulo quita la protección. */
  private async protect(
    nanobookId: string,
    document: Document,
    passwordHash: string | null,
  ): Promise<Result<DocumentAccessAdminError, void>> {
    const documentId = document.getDocumentId().getValue();
    const now = this.clock();

    // Guardar el hash sube la versión: revoca cualquier grant anterior.
    const stored = await this.accessRepository.setPasswordHash(documentId, passwordHash, now);
    if (!stored.isSuccess) return Result.fail(stored.getError());

    const marked = document.withSecured(passwordHash !== null, now);
    if (!marked.isSuccess) return Result.fail(marked.getError());
    const updated = await this.contentRepository.updateMany(nanobookId, [
      { document: marked.getValue(), expectedRevision: document.getRevision() },
    ]);
    if (!updated.isSuccess) return Result.fail(updated.getError());

    const published = await this.eventBus.publish(new DocumentUpdated(documentId, nanobookId));
    if (!published.isSuccess) return Result.fail(published.getError());
    return Result.ok();
  }
}
