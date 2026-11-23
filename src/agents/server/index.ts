import { db } from "../../shared/infrastructure/database/drizzleDatabase";
import { RegisterTools as RegisterToolsUseCase } from "./application/RegisterTools";
import type { AgentAuditWriter } from "./application/ports/AgentAuditWriter";
import { DrizzleAgentAuditWriter } from "./infrastructure/audit/DrizzleAgentAuditWriter";
import { createMcpEndpoint, type McpAuthentication } from "./infrastructure/mcp/createMcpEndpoint";
import { McpToolRegistry } from "./infrastructure/mcp/McpToolRegistry";

export type { AgentActor } from "./application/dto";
export { AgentScopeDeniedError } from "./application/errors";
export type { McpAuthentication } from "./infrastructure/mcp/createMcpEndpoint";

/** Lo único que un módulo necesita de `agents`: registrar una herramienta. */
export type RegisterTools = Pick<RegisterToolsUseCase, "register">;

/**
 * Compositor de `agents`. Expone `registerTools`, la capacidad que reciben los demás módulos
 * para exponer sus herramientas, y `mcpEndpoint`, el `POST /mcp` que las sirve con un servidor
 * MCP por solicitud, autenticado con la `authentication` que recibe.
 */
export class AgentModule {
  private constructor(
    public readonly registerTools: RegisterTools,
    public readonly mcpEndpoint: (request: Request) => Promise<Response>,
  ) {}

  /** `audit` solo se sustituye en pruebas; en producción escribe siempre en la base de datos. */
  static create(
    authentication: McpAuthentication,
    audit: AgentAuditWriter = new DrizzleAgentAuditWriter(db),
  ): AgentModule {
    const tools = new McpToolRegistry(audit);
    const mcpEndpoint = createMcpEndpoint({
      auth: authentication.auth,
      resource: authentication.mcpResource,
      tools,
    });
    return new AgentModule(new RegisterToolsUseCase(tools), mcpEndpoint);
  }
}
