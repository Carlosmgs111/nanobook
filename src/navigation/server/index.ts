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
import type { DocumentsGraph as NavigationGraph } from "./domain/types";
import { NavigationService } from "./application/NavigationService";
import { DocumentsGraph } from "./infraestructure/DocumentsGraph";
import { createNavigationGraphCache } from "./infraestructure/createNavigationGraphCache";

type NavigationDocuments = Pick<DocumentModule, "viewDocuments">;

/**
 * El libro cuya navegación se pide: su identidad, el slug de sus URLs públicas (`/n/<slug>`) y el nombre
 * que muestran las migas y la barra lateral. Lo aporta quien invoca, porque navigation no conoce nanobooks.
 */
export interface NavigationBook {
  id: string;
  slug: string;
  name: string;
}

export interface NavigationRequest {
  nanobook: NavigationBook;
  /** Quien mira. Documents decide con él qué documentos ve y cuáles salen redactados. */
  viewer: Subject;
}

const ROOT_PATH = "index";

export class NavigationModule {
  /**
   * Navegaciones ya resueltas en cada petición, por quien mira y por libro. La clave es la propia
   * petición: se libera con ella y nunca se comparte entre lectores.
   */
  private readonly resolved = new WeakMap<Request, Map<Subject, Map<string, Promise<NavigationService>>>>();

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
   * Navegación del libro para quien mira, la única entrada del módulo: los componentes la piden con
   * las identidades del libro y del lector, y navigation hace el resto.
   *
   * - Se construye una sola vez por petición: los componentes de una página que piden el mismo libro
   *   para el mismo lector reciben la misma promesa (y el mismo grafo).
   * - Nunca falla: los componentes la resuelven durante el render, cuando la respuesta puede haber
   *   empezado a enviarse, así que un fallo se registra y se entrega una navegación vacía en lugar de
   *   cortar la página.
   */
  resolve(request: Request, { nanobook, viewer }: NavigationRequest): Promise<NavigationService> {
    let byViewer = this.resolved.get(request);
    if (!byViewer) this.resolved.set(request, (byViewer = new Map()));
    let byBook = byViewer.get(viewer);
    if (!byBook) byViewer.set(viewer, (byBook = new Map()));
    let navigation = byBook.get(nanobook.id);
    if (!navigation) {
      navigation = this.build({ nanobook, viewer }).catch((error: unknown) => {
        console.error("No se pudo construir la navegación del nanobook", nanobook.id, error);
        return this.serviceFor(nanobook, new DocumentsGraph([]));
      });
      byBook.set(nanobook.id, navigation);
    }
    return navigation;
  }

  /**
   * Documents entrega los documentos ya acotados al lector (`viewDocuments`); el grafo se cachea por
   * nanobook y por la visibilidad que documents decidió.
   */
  private async build({ nanobook, viewer }: NavigationRequest): Promise<NavigationService> {
    const view = await this.documents.viewDocuments.execute(nanobook.id, viewer);
    const navigationGraph = await this.graphCache.getOrCreate(
      nanobook.id,
      view.visibility,
      async () => new DocumentsGraph(await view.list()),
    );
    return this.serviceFor(nanobook, navigationGraph);
  }

  private serviceFor(nanobook: NavigationBook, graph: NavigationGraph): NavigationService {
    return new NavigationService(graph, { rootPath: ROOT_PATH, basePath: `/n/${nanobook.slug}` });
  }
}
