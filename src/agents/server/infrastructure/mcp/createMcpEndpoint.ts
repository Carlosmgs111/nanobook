import { requireMcpAuth } from "@better-auth/mcp";
import { type AuthInfo, createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import type { AgentActor } from "../../application/dto";
import { readMcpActor } from "../oauth/McpActorReader";
import type { McpToolRegistry } from "./McpToolRegistry";
import { NANOBOOK_MCP_INSTRUCTIONS } from "./nanobookMcpInstructions";

/** La instancia de Better Auth que verifica el token OAuth del agente. */
type McpAuth = Parameters<typeof requireMcpAuth>[0];

/** Lo que `agents` necesita de la autenticación: el verificador del token y la URL del recurso MCP. */
export interface McpAuthentication {
  readonly auth: McpAuth;
  readonly mcpResource: string;
}

export interface McpEndpointOptions {
  auth: McpAuth;
  /** URL del recurso MCP protegido (audiencia del token). */
  resource: string;
  /** Herramientas que se montan en el servidor nuevo de cada solicitud. */
  tools: McpToolRegistry;
}

/** El actor viaja de la solicitud al servidor en el `authInfo` que el handler reenvía a la fábrica. */
function toAuthInfo(actor: AgentActor): AuthInfo {
  // El token ya lo verificó `requireMcpAuth`; no se reenvía al servidor.
  return { token: "", clientId: actor.oauthClientId, scopes: [...actor.scopes], extra: { actorId: actor.actorId } };
}

function actorFrom(authInfo: AuthInfo | undefined): AgentActor {
  const actorId = authInfo?.extra?.actorId;
  if (!authInfo || typeof actorId !== "string") {
    throw new Error("La solicitud MCP llegó sin la identidad del actor");
  }
  return { actorId, oauthClientId: authInfo.clientId, scopes: authInfo.scopes };
}

/**
 * Endpoint HTTP del servidor MCP: verifica el token OAuth, obtiene el actor delegado de sus claims
 * y atiende la solicitud con un servidor nuevo (stateless, respuesta JSON). El handler se crea una
 * sola vez; solo el servidor, con las herramientas del actor, se construye en cada solicitud. Las
 * solicitudes sin token válido reciben el desafío OAuth con los scopes de nanobooks.
 */
export function createMcpEndpoint({ auth, resource, tools }: McpEndpointOptions) {
  const handler = createMcpHandler(
    ({ authInfo }) => {
      const server = new McpServer(
        { name: "nanobook", version: "0.5.1" },
        { instructions: NANOBOOK_MCP_INSTRUCTIONS },
      );
      tools.mount(server, actorFrom(authInfo));
      return server;
    },
    { legacy: "stateless", responseMode: "json" },
  );

  return requireMcpAuth(
    auth,
    async (request, claims) => handler.fetch(request, { authInfo: toAuthInfo(readMcpActor(claims)) }),
    { resource, challengeScopes: [AGENT_SCOPES.read, AGENT_SCOPES.write] },
  );
}
