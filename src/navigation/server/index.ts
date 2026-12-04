export type { NavigationService };
export type {
  Crumb,
  NavigationNode,
  ParentEntry,
  InvalidationResult,
} from "./domain/types";
import type { DocumentModule } from "../../documents/server";
import { DocumentCreated } from "../../documents/server/domain/events/DocumentCreated";
import { DocumentUpdated } from "../../documents/server/domain/events/DocumentUpdated";
import { DocumentDeleted } from "../../documents/server/domain/events/DocumentDeleted";
import { Result } from "../../shared/domain/Result";
import { EventBusError } from "../../shared/domain/bus/errors";
import type { EventBus, EventHandler } from "../../shared/domain/bus/EventBus";
import type { Subject } from "../../authorization/server";
import type { NavigationGraphCache } from "./application/NavigationGraphCache";
import { NavigationService } from "./application/NavigationService";
import { DocumentsGraph } from "./infraestructure/DocumentsGraph";
import { createNavigationGraphCache } from "./infraestructure/createNavigationGraphCache";

type NavigationDocuments = Pick<DocumentModule, "viewDocuments">;

/** El libro cuya navegación se pide: su identidad y el slug de sus URLs públicas (`/n/<slug>`). */
export interface NavigationBook {
  id: string;
  slug: string;
}

export interface NavigationRequest {
  nanobook: NavigationBook;
  /** Quien mira. Documents decide con él qué documentos ve y cuáles salen redactados. */
  viewer: Subject;
}

export class NavigationModule {
  private constructor(
    private readonly documents: NavigationDocuments,
    private readonly graphCache: NavigationGraphCache,
  ) {}

  static async create(
    documents: NavigationDocuments,
    eventBus: EventBus,
    graphCache: NavigationGraphCache = createNavigationGraphCache(),
  ) {
    const module = new NavigationModule(documents, graphCache);
    const handler: EventHandler<DocumentCreated> &
      EventHandler<DocumentUpdated> &
      EventHandler<DocumentDeleted> = {
      handle: async (event) => {
        if (!event.nanobookId) return Result.ok();
        try {
          await graphCache.invalidate(event.nanobookId);
          return Result.ok();
        } catch (error) {
          return Result.fail(
            new EventBusError("Failed to invalidate navigation documents", {
              cause: error,
            })
          );
        }
      },
    };
    eventBus.subscribe(DocumentCreated, handler);
    eventBus.subscribe(DocumentUpdated, handler);
    eventBus.subscribe(DocumentDeleted, handler);
    return module;
  }

  /**
   * Navegación del libro para quien mira. Documents entrega los documentos ya acotados a ese lector
   * (`viewDocuments`); el grafo se cachea por nanobook y por la visibilidad que documents decidió.
   */
  async getNavigation({ nanobook, viewer }: NavigationRequest): Promise<NavigationService> {
    const view = await this.documents.viewDocuments.execute(nanobook.id, viewer);
    const navigationGraph = await this.graphCache.getOrCreate(
      nanobook.id,
      view.visibility,
      async () => new DocumentsGraph(await view.list()),
    );
    return new NavigationService(navigationGraph, {
      rootPath: "index",
      basePath: `/n/${nanobook.slug}`,
    });
  }
}
