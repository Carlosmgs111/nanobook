import { McpServer } from "@modelcontextprotocol/server";
import type { AgentToolRegistry } from "../../shared/server/agents/AgentToolRegistry";
import { db } from "../../shared/infrastructure/database/drizzleDatabase";
import type { AgentActor } from "./application/dto";
import type { AgentAuditWriter } from "./application/ports/AgentAuditWriter";
import type { MarkdownBlockAdvisor } from "./application/ports/MarkdownBlockAdvisor";
import { registerAuthoringTools } from "./application/registerAuthoringTools";
import { DrizzleAgentAuditWriter } from "./infrastructure/audit/DrizzleAgentAuditWriter";
import { McpToolRegistry } from "./infrastructure/mcp/McpToolRegistry";
import { NANOBOOK_MCP_INSTRUCTIONS } from "./infrastructure/mcp/nanobookMcpInstructions";

export type { AgentActor } from "./application/dto";
export { AgentScopeDeniedError } from "./application/errors";
export type {
  MarkdownBlockAdvisor,
  MarkdownBlockIssue,
} from "./application/ports/MarkdownBlockAdvisor";

/**
 * Compositor de `agents`. Expone `registry` (el contrato `AgentToolRegistry`) para que los demás
 * módulos definan sus herramientas por composición, y monta todas en un servidor MCP por solicitud.
 */
export class AgentModule {
  private constructor(
    public readonly registry: AgentToolRegistry,
    private readonly mcp: McpToolRegistry,
  ) {}

  /** `audit` es sustituible solo para pruebas; en producción escribe en la base de datos. */
  static create(blocks: MarkdownBlockAdvisor, audit: AgentAuditWriter = new DrizzleAgentAuditWriter(db)): AgentModule {
    const mcp = new McpToolRegistry(audit);
    registerAuthoringTools(mcp, blocks);
    return new AgentModule(mcp, mcp);
  }

  /** Un servidor MCP nuevo para esta solicitud, con las herramientas registradas hasta ahora. */
  createMcpServer(actor: AgentActor) {
    const server = new McpServer(
      { name: "nanobook", version: "0.5.1" },
      { instructions: NANOBOOK_MCP_INSTRUCTIONS },
    );
    this.mcp.mount(server, actor);
    return server;
  }
}
