import type { APIRoute } from "astro";
import { BETTER_AUTH_URL } from "astro:env/server";
import type { RouteProtector } from "../../shared/server/capabilities/RouteProtector";
import { Subject } from "../../authorization/server";
import type { AuthenticatedUser } from "../shared/AuthSession";

import { createBetterAuth } from "./infrastructure/better-auth/BetterAuth";
import { BetterAuthSessionReader } from "./infrastructure/better-auth/BetterAuthSessionReader";
import { getMcpResource } from "./infrastructure/better-auth/McpOAuthConfig";
import { createAuthController } from "./infrastructure/http/AuthController";
import { withAuthenticatedSession } from "./infrastructure/http/withAuthenticatedSession";

export class AuthServerModule implements RouteProtector {
  /** La sesión de cada petición se lee una sola vez; la petición es la clave y se libera con ella. */
  private readonly sessions = new WeakMap<Request, Promise<AuthenticatedUser | null>>();
  private readonly viewers = new WeakMap<Request, Subject>();

  private constructor(
    public readonly auth: ReturnType<typeof createBetterAuth>,
    private readonly sessionReader: BetterAuthSessionReader,
    public readonly authController: APIRoute,
    /** URL del recurso MCP protegido: la audiencia de los tokens que emite este servidor. */
    public readonly mcpResource: string
  ) {}

  static create(): AuthServerModule {
    const auth = createBetterAuth();
    const sessionReader = new BetterAuthSessionReader(auth);

    return new AuthServerModule(
      auth,
      sessionReader,
      createAuthController(auth),
      getMcpResource(BETTER_AUTH_URL)
    );
  }

  protect(handler: APIRoute): APIRoute {
    return withAuthenticatedSession(this.sessionReader, handler);
  }

  /**
   * La sesión de la petición, leída una sola vez: la ruta, el layout y los componentes reciben la misma
   * respuesta. La primera lectura decide si se reenvían a la respuesta las cookies de renovación
   * (`responseHeaders`); las rutas leen en su frontmatter, antes de que empiece el render.
   */
  getSession(request: Request, responseHeaders?: Headers): Promise<AuthenticatedUser | null> {
    let session = this.sessions.get(request);
    if (!session) {
      session = responseHeaders
        ? this.sessionReader.getSessionForPage(request, responseHeaders)
        : this.sessionReader.getSession(request.headers);
      this.sessions.set(request, session);
    }
    return session;
  }

  /**
   * Quien mira en esta petición, para preguntar a `authorization`. Es perezoso (la sesión solo se lee
   * si una política la necesita) y siempre el mismo para la petición, así que la página, la navegación
   * y cualquier componente deciden con el mismo lector. Solo lee: nunca escribe en la respuesta, de
   * modo que puede usarse durante el render.
   */
  viewerFor(request: Request): Subject {
    let viewer = this.viewers.get(request);
    if (!viewer) {
      viewer = Subject.of(async () => (await this.getSession(request))?.id);
      this.viewers.set(request, viewer);
    }
    return viewer;
  }
}
