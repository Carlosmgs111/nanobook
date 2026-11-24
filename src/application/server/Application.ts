import { AuthServerModule } from "../../auth/server";
import { counterDemoBlock } from "../browser/components/CounterDemo/counterDemoBlock";
import { createAuthorizer, type Authorizer } from "../../authorization/server";
import { FinancialContentModule } from "../../financial-content/browser";
import { registerFinancialAgentGuides } from "../../financial-content/server";
import { SpreadsheetsModule } from "../../spreadsheets/browser";
import { SpreadsheetsServerModule } from "../../spreadsheets/server";
import { registerRenderingAgentTools, RenderingModule } from "../../rendering/server";
import { ProfileModule } from "../../profiles/server";
import { NanobookModule } from "../../nanobooks/server";
import { NavigationModule } from "../../navigation/server";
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
    public readonly navigationModule: NavigationModule,
    public readonly themeModule: ThemeModule,
    public readonly agentModule: AgentModule,
    public readonly renderingModule: RenderingModule,
    public readonly authorizer: Authorizer,
    public readonly spreadsheetsServerModule: SpreadsheetsServerModule,
  ) {}

  static async create(): Promise<Application> {
    const authServerModule = await AuthServerModule.create();
    const routeProtector: RouteProtector = authServerModule;
    const profileModule = ProfileModule.create(routeProtector);
    const eventBus = new InMemoryEventBus();
    // Cada módulo registra su política en el autorizador al crearse.
    const authorization = createAuthorizer();
    const authorizer: Authorizer = authorization;
    // Rendering y contenido financiero no dependen de nanobooks; van primero porque las
    // herramientas de autoría validan contra el registro de bloques ya completo.
    const renderingModule = RenderingModule.create(eventBus);
    FinancialContentModule.create(renderingModule.blocks);
    SpreadsheetsModule.create(renderingModule.blocks);
    renderingModule.blocks.register([counterDemoBlock]);
    const agentModule = AgentModule.create(authServerModule);
    registerRenderingAgentTools(agentModule.registerTools, agentModule.registerGuides, renderingModule.blocks);
    registerFinancialAgentGuides(agentModule.registerGuides);
    const nanobookModule = await NanobookModule.create(
      eventBus,
      authorization,
      agentModule.registerTools,
      agentModule.registerGuides,
    );
    const navigationModule = await NavigationModule.create(
      nanobookModule.documentModule,
      eventBus,
    );
    const spreadsheetsServerModule = SpreadsheetsServerModule.create(nanobookModule.documentModule, authorizer);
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
