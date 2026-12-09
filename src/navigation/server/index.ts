export { navigationLayoutPieces } from "./layoutPieces";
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
 * que muestran las migas y la barra lateral.
 */
export interface NavigationBook {
  id: string;
  slug: string;
  name: string;
}

/**
 * De dónde saca navigation las identidades de cada petición. Las aporta `Application` al componer, con
 * capacidades de otros módulos: navigation no depende de `auth` ni de `nanobooks`, solo de este contrato.
 */
export interface NavigationIdentities {
  /** Quien mira en la petición; siempre el mismo para una misma petición (`auth`). */
  viewerFor(request: Request): Subject;
  /** El libro del slug, solo si quien mira puede leerlo (`nanobooks`). Puede lanzar si no puede decidir. */
  bookFor(request: Request, slug: string, viewer: Subject): Promise<NavigationBook | null>;
}

/** La navegación resuelta para la petición: el libro y el servicio que la recorre. */
export interface ResolvedNavigation {
  book: NavigationBook;
  service: NavigationService;
}

interface NavigationRequest {
  nanobook: NavigationBook;
  /** Quien mira. Documents decide con él qué documentos ve y cuáles salen redactados. */
  viewer: Subject;
}

const ROOT_PATH = "index";

export class NavigationModule {
  /**
   * Navegaciones ya resueltas en cada petición, por libro. La clave es la propia petición: se libera
   * con ella y nunca se comparte entre lectores (el lector es uno por petición).
   */
  private readonly resolved = new WeakMap<Request, Map<string, Promise<ResolvedNavigation | null>>>();

  private constructor(
    private readonly documents: NavigationDocuments,
    private readonly identities: NavigationIdentities,
    private readonly graphCache: NavigationGraphCache,
  ) {}

  static async create(
    documents: NavigationDocuments,
    eventBus: EventBus,
    identities: NavigationIdentities,
    graphCache: NavigationGraphCache = createNavigationGraphCache(),
  ) {
    const module = new NavigationModule(documents, identities, graphCache);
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
   * Navegación del libro de la ruta, la única entrada del módulo. Los componentes la piden con la
   * petición y el slug del libro (`DocumentPageContext.nanobookSlug`, que arma la página de documents): quién mira y qué libro es los obtiene
   * navigation de sus `NavigationIdentities`.
   *
   * - Sin slug, o si el libro no existe o quien mira no puede leerlo, devuelve `null`.
   * - Se resuelve una sola vez por petición: los componentes de una página reciben la misma promesa.
   * - Nunca falla: se resuelve durante el render, cuando la respuesta puede haber empezado a enviarse.
   *   Si no se puede identificar el libro, registra el error y devuelve `null`; si falla el grafo,
   *   registra el error y entrega una navegación vacía del libro.
   */
  resolve(request: Request, nanobookSlug: string | undefined): Promise<ResolvedNavigation | null> {
    if (!nanobookSlug) return Promise.resolve(null);
    let bySlug = this.resolved.get(request);
    if (!bySlug) this.resolved.set(request, (bySlug = new Map()));
    let navigation = bySlug.get(nanobookSlug);
    if (!navigation) {
      navigation = this.resolveFor(request, nanobookSlug);
      bySlug.set(nanobookSlug, navigation);
    }
    return navigation;
  }

  private async resolveFor(request: Request, nanobookSlug: string): Promise<ResolvedNavigation | null> {
    const viewer = this.identities.viewerFor(request);
    let book: NavigationBook | null;
    try {
      book = await this.identities.bookFor(request, nanobookSlug, viewer);
    } catch (error) {
      console.error("No se pudo identificar el nanobook de la navegación", nanobookSlug, error);
      return null;
    }
    if (!book) return null;
    const nanobook = book;
    const service = await this.build({ nanobook, viewer }).catch((error: unknown) => {
      console.error("No se pudo construir la navegación del nanobook", nanobook.id, error);
      return this.serviceFor(nanobook, new DocumentsGraph([]));
    });
    return { book: nanobook, service };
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
