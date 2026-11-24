import type { APIRoute } from "astro";
import { BETTER_AUTH_URL } from "astro:env/server";
import type { RouteProtector } from "../../shared/server/capabilities/RouteProtector";

import { createBetterAuth } from "./infrastructure/better-auth/BetterAuth";
import { BetterAuthSessionReader } from "./infrastructure/better-auth/BetterAuthSessionReader";
import {
  DEFAULT_APPLICATION_URL,
  getMcpResource,
  getTrustedApplicationOrigins,
} from "./infrastructure/better-auth/McpOAuthConfig";
import { createAuthController } from "./infrastructure/http/AuthController";
import { withAuthenticatedSession } from "./infrastructure/http/withAuthenticatedSession";

export class AuthServerModule implements RouteProtector {
  private constructor(
    public readonly auth: ReturnType<typeof createBetterAuth>,
    private readonly sessionReader: BetterAuthSessionReader,
    public readonly authController: APIRoute,
    /** URL del recurso MCP protegido: la audiencia de los tokens que emite este servidor. */
    public readonly mcpResource: string,
    private readonly trustedOrigins: readonly string[]
  ) {}

  static create(): AuthServerModule {
    const auth = createBetterAuth();
    const sessionReader = new BetterAuthSessionReader(auth);

    return new AuthServerModule(
      auth,
      sessionReader,
      createAuthController(auth),
      getMcpResource(BETTER_AUTH_URL),
      getTrustedApplicationOrigins(BETTER_AUTH_URL ?? DEFAULT_APPLICATION_URL)
    );
  }

  protect(handler: APIRoute): APIRoute {
    return withAuthenticatedSession(this.sessionReader, handler, this.trustedOrigins);
  }

  getSession(request: Request, responseHeaders?: Headers) {
    return responseHeaders
      ? this.sessionReader.getSessionForPage(request, responseHeaders)
      : this.sessionReader.getSession(request.headers);
  }
}
