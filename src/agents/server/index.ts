import { z } from "zod";
import { Result } from "../../shared/domain/Result";
import { db } from "../../shared/infrastructure/database/drizzleDatabase";
import { AGENT_SCOPES } from "../../shared/server/agents/AgentToolDefinition";
import { GetGuide } from "./application/GetGuide";
import { RegisterGuides as RegisterGuidesUseCase } from "./application/RegisterGuides";
import { RegisterTools as RegisterToolsUseCase } from "./application/RegisterTools";
import type { AgentAuditWriter } from "./application/ports/AgentAuditWriter";
import { DrizzleAgentAuditWriter } from "./infrastructure/audit/DrizzleAgentAuditWriter";
import { InMemoryGuideCatalog } from "./infrastructure/guides/InMemoryGuideCatalog";
import { createMcpEndpoint, type McpAuthentication } from "./infrastructure/mcp/createMcpEndpoint";
import { McpToolRegistry } from "./infrastructure/mcp/McpToolRegistry";

export type { AgentActor } from "./application/dto";
export { AgentScopeDeniedError } from "./application/errors";
export type { McpAuthentication } from "./infrastructure/mcp/createMcpEndpoint";

/** Lo único que un módulo necesita de `agents` para exponer una herramienta. */
export type RegisterTools = Pick<RegisterToolsUseCase, "register">;

/** Lo único que un módulo necesita de `agents` para dar instrucciones de uso al agente. */
export type RegisterGuides = Pick<RegisterGuidesUseCase, "register">;

/**
 * Compositor de `agents`. Expone `registerTools` y `registerGuides`, las capacidades que reciben
 * los demás módulos para exponer sus herramientas y sus guías de uso, y `mcpEndpoint`, el
 * `POST /mcp` que las sirve con un servidor MCP por solicitud, autenticado con la
 * `authentication` que recibe.
 */
export class AgentModule {
  private constructor(
    public readonly registerTools: RegisterTools,
    public readonly registerGuides: RegisterGuides,
    public readonly mcpEndpoint: (request: Request) => Promise<Response>,
  ) {}

  /** `audit` solo se sustituye en pruebas; en producción escribe siempre en la base de datos. */
  static create(
    authentication: McpAuthentication,
    audit: AgentAuditWriter = new DrizzleAgentAuditWriter(db),
  ): AgentModule {
    const tools = new McpToolRegistry(audit);
    const registerTools = new RegisterToolsUseCase(tools);
    const guides = new InMemoryGuideCatalog();
    const getGuide = new GetGuide(guides);

    registerTools.register({
      name: "get_guide",
      description:
        "Instrucciones de uso por tema. Sin `topic` devuelve el índice de guías disponibles. Consúltalas antes de escribir bloques o documentos.",
      scope: AGENT_SCOPES.read,
      format: "text",
      input: z.object({
        topic: z.string().optional().describe("Tema de la guía; omítelo para ver el índice."),
      }),
      handler: async ({ input }) => Result.ok(getGuide.execute(input.topic)),
    });

    const mcpEndpoint = createMcpEndpoint({
      auth: authentication.auth,
      resource: authentication.mcpResource,
      tools,
    });
    return new AgentModule(registerTools, new RegisterGuidesUseCase(guides), mcpEndpoint);
  }
}
