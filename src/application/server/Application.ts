import { AuthServerModule } from "../../auth/server";
import { counterDemoBlock } from "../browser/components/CounterDemo/counterDemoBlock";
import { createAuthorizer, type Authorizer } from "../../authorization/server";
import { FinancialContentServerModule } from "../../financial-content/server";
import { SpreadsheetsModule } from "../../spreadsheets/browser";
import { SpreadsheetsServerModule } from "../../spreadsheets/server";
import { RenderingModule } from "../../rendering/server";
import { ProfileModule } from "../../profiles/server";
import { NanobookModule } from "../../nanobooks/server";
import { NavigationModule, navigationLayoutPieces } from "../../navigation/server";
import { NavigationBlocksModule, NavigationLayoutModule } from "../../navigation/browser";
import { createLayoutRegions, type LayoutRegions } from "../../layouts/regions";
import { DocumentsLayoutModule } from "../../documents/browser/layoutPieces";
import { createLayoutPieceRegistry, layoutPiecesGuide, validateLayout, type LayoutPieceRegistry } from "../../layouts/pieces";
import { documentsLayoutPieces, type LayoutValidator } from "../../documents/server";
import { defaultDocumentLayout } from "./defaultDocumentLayout";
import type { RouteProtector } from "../../shared/server/capabilities/RouteProtector";
import { InMemoryEventBus } from "../../shared/infrastructure/InMemoryEventBus";
import { ThemeModule } from "../../theme/server";
import { AgentModule } from "../../agents/server";

export class Application {
  private constructor(
    public readonly authServerModule: AuthServerModule,
    public readonly routeProtector: RouteProtector,
    public readonly profileModule: ProfileModule,
    public readonly nanobookModule: NanobookModule,
    /** Opcional: sin navigation no hay barra lateral, migas ni bloque `index-list`. */
    public readonly navigationModule: NavigationModule | null,
    public readonly themeModule: ThemeModule,
    public readonly agentModule: AgentModule,
    public readonly renderingModule: RenderingModule,
    public readonly authorizer: Authorizer,
    public readonly spreadsheetsServerModule: SpreadsheetsServerModule,
    public readonly layoutRegions: LayoutRegions,
    public readonly layoutPieces: LayoutPieceRegistry,
  ) {}

  static async create(): Promise<Application> {
    const authServerModule = await AuthServerModule.create();
    const routeProtector: RouteProtector = authServerModule;
    const profileModule = ProfileModule.create(routeProtector);
    const eventBus = new InMemoryEventBus();
    // Cada módulo registra su política en el autorizador al crearse.
    const authorization = createAuthorizer();
    const authorizer: Authorizer = authorization;
    // `agents` va primero porque cada módulo registra solo sus herramientas y guías al componerse.
    // Rendering y contenido financiero no dependen de nanobooks; la validación de bloques valida
    // contra el registro vivo, así que no importa el orden en que se registren los bloques.
    const agentModule = AgentModule.create(authServerModule);
    const renderingModule = RenderingModule.create(eventBus, agentModule.registerTools, agentModule.registerGuides);
    FinancialContentServerModule.create(renderingModule.blocks, agentModule.registerGuides);
    SpreadsheetsModule.create(renderingModule.blocks);
    NavigationBlocksModule.create(renderingModule.blocks);
    renderingModule.blocks.register([counterDemoBlock]);
    // Piezas que los documentos pueden ubicar en las regiones del layout; cada módulo compuesto ofrece las suyas.
    const layoutPieces = createLayoutPieceRegistry();
    layoutPieces.register(navigationLayoutPieces);
    layoutPieces.register(documentsLayoutPieces);
    agentModule.registerGuides.register(layoutPiecesGuide(layoutPieces));
    const validateDocumentLayout: LayoutValidator = (placements) =>
      validateLayout(layoutPieces, placements).issues.map(({ region, name, message }) => ({ region, name, message }));
    const nanobookModule = await NanobookModule.create(
      eventBus,
      authorization,
      agentModule.registerTools,
      agentModule.registerGuides,
      { validate: validateDocumentLayout, defaultLayout: defaultDocumentLayout(layoutPieces) },
    );
    // Navigation obtiene por petición quién mira (auth) y qué libro es (nanobooks); no depende de ellos.
    const navigationModule = await NavigationModule.create(
      nanobookModule.documentModule,
      eventBus,
      {
        viewerFor: (request) => authServerModule.viewerFor(request),
        bookFor: nanobookModule.bookFor,
      },
    );
    // Las regiones del layout las ocupan los módulos compuestos; el layout no los conoce.
    const layoutRegions = createLayoutRegions();
    NavigationLayoutModule.create(layoutRegions);
    DocumentsLayoutModule.create(layoutRegions);
    const spreadsheetsServerModule = SpreadsheetsServerModule.create(
      nanobookModule.documentModule,
      agentModule.registerGuides,
    );
    const themeModule = ThemeModule.create(
      routeProtector,
      nanobookModule.setNanobookTheme,
    );
    return new Application(
      authServerModule,
      routeProtector,
      profileModule,
      nanobookModule,
      navigationModule,
      themeModule,
      agentModule,
      renderingModule,
      authorizer,
      spreadsheetsServerModule,
      layoutRegions,
      layoutPieces,
    );
  }
}

let appPromise: Promise<Application> | null = null;

export function getApp(): Promise<Application> {
  if (!appPromise) {
    appPromise = Application.create();
  }
  return appPromise;
}
