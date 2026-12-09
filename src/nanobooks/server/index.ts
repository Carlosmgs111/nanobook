import { db } from "../../shared/infrastructure/database/drizzleDatabase";
import { DocumentModule, type LayoutDeclaration, type LayoutValidator } from "../../documents/server";
import type { Authorization } from "../../authorization/server";
import type { EventBus } from "../../shared/domain/bus/EventBus";
import type { RegisterGuides, RegisterTools } from "../../agents/server";
import { ReadableNanobooks } from "./application/ReadableNanobooks";
import { IdentifyNanobook } from "./application/IdentifyNanobook";
import { registerNanobookAgentGuides } from "./infraestructure/agents/registerNanobookAgentGuides";
import { registerNanobookAgentTools } from "./infraestructure/agents/registerNanobookAgentTools";
import { NanobookAccessPolicy } from "./infraestructure/access/NanobookAccessPolicy";
import { CreateNanobook } from "./application/CreateNanobook";
import { LifeCycle } from "./application/LifeCycle";
import { NanobookLifecycleController } from "./infraestructure/rest/NanobookLifecycleController";
import { Reading } from "./application/Reading";
import { CreateNanobookController } from "./infraestructure/rest/CreateNanobookController";
import { ListNanobooksController } from "./infraestructure/rest/ListNanobooksController";
import { DrizzleNanobookRepository } from "./infraestructure/repository/DrizzleNanobookRepository";
import { DocumentModuleRootDocument } from "./infraestructure/documents/DocumentModuleRootDocument";
import { createNanobookReadCache } from "./infraestructure/cache/createNanobookReadCache";
import { NanobookRouteGuard } from "./infraestructure/rest/NanobookRouteGuard";

export { Nanobook } from "./domain/Nanobook";
export type {
  NanobookSettings,
  NanobookSetupStatus,
  NanobookVisibility,
} from "./domain/types";
export { NanobookNotFoundError } from "./domain/errors";
export type { ResolvedNanobookRoute } from "./infraestructure/rest/NanobookRouteGuard";
export type { NanobookIdentity } from "./application/IdentifyNanobook";

export class NanobookModule {
  private constructor(
    public readonly createNanobook: CreateNanobook,
    public readonly updateNanobook: LifeCycle["update"],
    public readonly createNanobookController: CreateNanobookController,
    public readonly listNanobooks: Reading["listNanobooks"],
    public readonly listNanobooksController: ListNanobooksController,
    public readonly documentModule: DocumentModule,
    public readonly lifecycleController: NanobookLifecycleController,
    public readonly listPublicNanobooks: Reading["listPublicNanobooks"],
    public readonly setNanobookTheme: LifeCycle["setNanobookTheme"],
    public readonly resolveRoute: NanobookRouteGuard["resolve"],
    /** Identidad (`id`, `slug`, `name`) del nanobook de un slug, solo si quien mira puede leerlo. */
    public readonly bookFor: IdentifyNanobook["execute"]
  ) {}

  static async create(
    eventBus: EventBus,
    authorization: Authorization,
    agentTools: RegisterTools,
    agentGuides: RegisterGuides,
    /** Validación del layout y layout por defecto que usan los documentos. */
    documentLayouts: { validate: LayoutValidator; defaultLayout: LayoutDeclaration }
  ): Promise<NanobookModule> {
    const repository = new DrizzleNanobookRepository(db);
    authorization.register(new NanobookAccessPolicy(repository));
    const readCache = createNanobookReadCache();
    const documentModule = await DocumentModule.create(eventBus, authorization, agentTools, agentGuides, documentLayouts);
    const lifeCycle = new LifeCycle(repository, readCache, authorization);
    const reading = new Reading(repository, readCache);
    const createNanobook = new CreateNanobook(
      repository,
      new DocumentModuleRootDocument(documentModule),
      readCache
    );
    registerNanobookAgentTools(agentTools, {
      readable: new ReadableNanobooks(reading, authorization),
      createNanobook,
      updateNanobook: lifeCycle.update,
    });
    registerNanobookAgentGuides(agentGuides);

    return new NanobookModule(
      createNanobook,
      lifeCycle.update,
      new CreateNanobookController(createNanobook),
      reading.listNanobooks,
      new ListNanobooksController(reading.listNanobooks),
      documentModule,
      new NanobookLifecycleController(lifeCycle.update, lifeCycle.delete),
      reading.listPublicNanobooks,
      lifeCycle.setNanobookTheme,
      new NanobookRouteGuard(reading.getNanobookBySlug).resolve,
      new IdentifyNanobook(reading, authorization).execute
    );
  }
}
