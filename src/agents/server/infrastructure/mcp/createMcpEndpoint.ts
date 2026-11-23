import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { readMcpActor } from "../oauth/McpActorReader";
import { createMcpServer } from "./createMcpServer";
import type { McpToolRegistry } from "./McpToolRegistry";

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

/**
 * Endpoint HTTP del servidor MCP: verifica el token OAuth, obtiene el actor delegado de sus claims
 * y atiende la solicitud con un servidor nuevo (stateless, respuesta JSON). Las solicitudes sin
 * token válido reciben el desafío OAuth con los scopes de nanobooks.
 */
export function createMcpEndpoint({ auth, resource, tools }: McpEndpointOptions) {
  return requireMcpAuth(
    auth,
    async (request, claims) => {
      const actor = readMcpActor(claims);
      const handler = createMcpHandler(() => createMcpServer(tools, actor), { legacy: "stateless", responseMode: "json" });
      return handler.fetch(request);
    },
    { resource, challengeScopes: [AGENT_SCOPES.read, AGENT_SCOPES.write] },
  );
}
