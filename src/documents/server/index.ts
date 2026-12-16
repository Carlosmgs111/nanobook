import { BETTER_AUTH_SECRET } from "astro:env/server";
import type { EventBus } from "../../shared/domain/bus/EventBus";
import { db } from "../../shared/infrastructure/database/drizzleDatabase";
import type { Authorization } from "../../authorization/server";
import type { RegisterGuides, RegisterTools } from "../../agents/server";
import { ListDocumentsForActor } from "./application/agents/ListDocumentsForActor";
import { ReadDocumentForActor } from "./application/agents/ReadDocumentForActor";
import { registerDocumentAgentGuides } from "./infraestructure/agents/registerDocumentAgentGuides";
import { registerDocumentAgentTools } from "./infraestructure/agents/registerDocumentAgentTools";
import { DocumentPasswordPolicy } from "./infraestructure/access/DocumentPasswordPolicy";
import { DocumentPasswordAdmin } from "./application/access/DocumentPasswordAdmin";
import { UnlockDocument } from "./application/access/UnlockDocument";
import { InvalidateDocumentSourceCache } from "./application/event-handlers/InvalidateDocumentSourceCache";
import { CreateDocument } from "./application/CreateDocument";
import { DeleteDocument } from "./application/DeleteDocument";
import { GetAllDocuments } from "./application/GetAllDocuments";
import { GetDocument } from "./application/GetDocument";
import { ReadDocumentForWrite } from "./application/ReadDocumentForWrite";
import { ListReadableDocuments } from "./application/ListReadableDocuments";
import { ReadDocument } from "./application/ReadDocument";
import { UpdateDocument } from "./application/UpdateDocument";
import type { LayoutDeclaration } from "./domain/layout/DocumentLayout";
import type { LayoutValidator } from "./domain/ports/LayoutValidator";
import { ViewDocuments } from "./application/ViewDocuments";
import { CanWriteDocuments } from "./application/CanWriteDocuments";
import { DEFAULT_ACCESS_GRANT_POLICY } from "./domain/access/AccessGrantPolicy";
import { DocumentCreated } from "./domain/events/DocumentCreated";
import { DocumentDeleted } from "./domain/events/DocumentDeleted";
import { DocumentUpdated } from "./domain/events/DocumentUpdated";
import { DrizzleDocumentAccessRepository } from "./infraestructure/access/DrizzleDocumentAccessRepository";
import { DrizzleUnlockAttemptLimiter } from "./infraestructure/access/DrizzleUnlockAttemptLimiter";
import { HmacAccessGrantCodec } from "./infraestructure/access/HmacAccessGrantCodec";
import { ScryptPasswordHasher } from "./infraestructure/access/ScryptPasswordHasher";
import { createDocumentSourceCache } from "./infraestructure/cache/createDocumentSourceCache";
import { UnifiedDocumentParser } from "./infraestructure/parse/DocumentParser";
import { DrizzleContentRepository } from "./infraestructure/repository/DrizzleContentRepository";
import { CreateDocumentController } from "./infraestructure/rest/CreateDocumentController";
import { DeleteDocumentController } from "./infraestructure/rest/DeleteDocumentController";
import { DocumentAccessAdminController } from "./infraestructure/rest/DocumentAccessAdminController";
import { UnlockDocumentController } from "./infraestructure/rest/UnlockDocumentController";
import { UpdateDocumentController } from "./infraestructure/rest/UpdateDocumentController";
import { DocumentRouteGuard } from "./infraestructure/rest/DocumentRouteGuard";

export { documentsLayoutPieces } from "./layoutPieces";
export type { LayoutDeclaration, LayoutPlacement } from "./domain/layout/DocumentLayout";
export type { LayoutValidator } from "./domain/ports/LayoutValidator";
export type { DocumentLayoutIssue } from "./domain/errors";
export type { Document } from "./domain/Document";
export type { Heading } from "./domain/Heading";
export type { DocumentPageContext, LayoutCatalogRegion } from "./DocumentPageContext";
export type { CreateDocumentRequest } from "./application/dto/CreateDocumentRequest";
export type { UpdateDocumentRequest } from "./application/dto/UpdateDocumentRequest";
export type { SerializedEntry } from "./application/dto/SerializedEntry";
export type { DocumentViewer, ReadDocumentResult } from "./application/ReadDocument";
export type { DocumentsView } from "./application/ViewDocuments";
export type { DocumentsVisibility } from "./application/access/documentAccess";
export type { ResolvedDocumentRoute } from "./infraestructure/rest/DocumentRouteGuard";

export { DocumentCreated } from "./domain/events/DocumentCreated";
export { DocumentUpdated } from "./domain/events/DocumentUpdated";
export { DocumentDeleted } from "./domain/events/DocumentDeleted";
export { DocumentAlreadyExistsError, DocumentRepositoryError, DocumentRevisionConflictError } from "./domain/errors";
export { DocumentId } from "./domain/DocumentId";
export { DocumentPath } from "./domain/DocumentPath";

/** Compositor de documentos: lo que expone al resto de módulos y las rutas HTTP. */
export class DocumentModule {
  private constructor(
    public readonly createDocument: CreateDocument,
    public readonly updateDocument: UpdateDocument,
    public readonly readDocument: ReadDocument,
    public readonly readDocumentForWrite: ReadDocumentForWrite,
    public readonly listReadableDocuments: ListReadableDocuments,
    public readonly viewDocuments: ViewDocuments,
    public readonly canWriteDocuments: CanWriteDocuments,
    public readonly createDocumentController: CreateDocumentController,
    public readonly updateDocumentController: UpdateDocumentController,
    public readonly deleteDocumentController: DeleteDocumentController,
    public readonly documentAccessAdminController: DocumentAccessAdminController,
    public readonly unlockDocumentController: UnlockDocumentController,
    public readonly resolveDocumentRoute: DocumentRouteGuard["resolve"],
    public readonly resolveWriteRoute: DocumentRouteGuard["resolveWrite"],
  ) {}

  /**
   * Compone el módulo y registra en `authorization` la política de contraseña. Esa política es una
   * restricción (nunca concede): sin registrarla, la protección de lectura no se aplica y un documento
   * protegido de un nanobook público se serviría sin desafío; por eso `create` la registra siempre.
   */
  static async create(
    eventBus: EventBus,
    authorization: Authorization,
    agentTools: RegisterTools,
    agentGuides: RegisterGuides,
    /** Cómo valida el layout el registro de piezas y qué layout recibe un documento sin padre que lo declare. */
    layouts: { validate: LayoutValidator; defaultLayout: LayoutDeclaration },
  ) {
    const contentRepository = new DrizzleContentRepository(db, new UnifiedDocumentParser());

    // Escritura: cada caso de uso exige permiso de escritura sobre el nanobook.
    const createDocument = new CreateDocument(contentRepository, eventBus, authorization, layouts);
    const updateDocument = new UpdateDocument(contentRepository, eventBus, authorization, layouts.validate);
    const deleteDocument = new DeleteDocument(contentRepository, eventBus, authorization);

    // Lectura sin protección, con la caché de fuentes invalidada por los eventos de documento. Son piezas
    // internas: solo las usan los casos de uso que autorizan; el módulo no las expone.
    const sourceCache = createDocumentSourceCache();
    const getAllDocuments = new GetAllDocuments(contentRepository);
    const getDocument = new GetDocument(contentRepository, sourceCache);
    const invalidateSourceCache = new InvalidateDocumentSourceCache(sourceCache);
    for (const event of [DocumentCreated, DocumentUpdated, DocumentDeleted]) {
      eventBus.subscribe(event, invalidateSourceCache);
    }

    // Protección por contraseña: desbloqueo, grants firmados y lecturas que los aplican.
    const accessRepository = new DrizzleDocumentAccessRepository(db);
    const grantCodec = new HmacAccessGrantCodec(BETTER_AUTH_SECRET ?? "nanobook-development-secret");
    const hasher = new ScryptPasswordHasher();
    const unlockLimiter = new DrizzleUnlockAttemptLimiter(db, DEFAULT_ACCESS_GRANT_POLICY);
    authorization.register(new DocumentPasswordPolicy(accessRepository, grantCodec));
    const unlockDocument = new UnlockDocument(
      getDocument,
      authorization,
      accessRepository,
      hasher,
      unlockLimiter,
      grantCodec,
      DEFAULT_ACCESS_GRANT_POLICY,
    );
    const readDocument = new ReadDocument(getDocument, authorization);
    const readDocumentForWrite = new ReadDocumentForWrite(getDocument, authorization);
    const listReadableDocuments = new ListReadableDocuments(getAllDocuments, authorization);
    // Conjunto de documentos para otros módulos (navigation): documents decide qué ve el lector.
    const viewDocuments = new ViewDocuments(getAllDocuments, authorization);

    // Herramientas de agente: lecturas que se autorizan solas y escrituras que ya autorizan por dentro.
    registerDocumentAgentTools(agentTools, {
      listDocuments: new ListDocumentsForActor(listReadableDocuments),
      readDocument: new ReadDocumentForActor(readDocument),
      createDocument,
      updateDocument,
    });
    registerDocumentAgentGuides(agentGuides);

    const routeGuard = new DocumentRouteGuard(readDocument, readDocumentForWrite);
    return new DocumentModule(
      createDocument,
      updateDocument,
      readDocument,
      readDocumentForWrite,
      listReadableDocuments,
      viewDocuments,
      new CanWriteDocuments(authorization),
      new CreateDocumentController(createDocument),
      new UpdateDocumentController(updateDocument),
      new DeleteDocumentController(deleteDocument),
      new DocumentAccessAdminController(
        new DocumentPasswordAdmin(contentRepository, accessRepository, hasher, eventBus, authorization),
      ),
      new UnlockDocumentController(unlockDocument),
      routeGuard.resolve,
      routeGuard.resolveWrite,
    );
  }
}
