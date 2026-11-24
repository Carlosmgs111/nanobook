import type { McpServer } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { Result } from "../../../../shared/domain/Result";
import type {
  AgentToolActor,
  AgentToolDefinition,
} from "../../../../shared/server/agents/AgentToolDefinition";
import { AgentScopeDeniedError } from "../../application/errors";
import type { AgentAuditWriter } from "../../application/ports/AgentAuditWriter";
import type { ToolRegistrar } from "../../application/ports/ToolRegistrar";
import { toMcpTextResult, toMcpToolResult } from "./McpToolResult";

type AnyDefinition = AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>;

/**
 * Guarda las herramientas definidas por los módulos y las monta en el servidor nuevo de cada
 * solicitud MCP, con el scope, la auditoría y el formato de resultado que declara cada definición.
 */
export class McpToolRegistry implements ToolRegistrar {
  private readonly definitions: AnyDefinition[] = [];

  constructor(private readonly audit: AgentAuditWriter) {}

  register<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>) {
    if (this.definitions.some((known) => known.name === tool.name)) {
      throw new Error(`La herramienta de agente ya está registrada: ${tool.name}`);
    }
    this.definitions.push(tool as unknown as AnyDefinition);
  }

  /** Registra todas las herramientas en el servidor nuevo de una solicitud. */
  mount(server: McpServer, actor: AgentToolActor) {
    for (const tool of this.definitions) {
      server.registerTool(
        tool.name,
        { description: tool.description, inputSchema: tool.input },
        async (input: Record<string, unknown>) => this.run(tool, actor, input),
      );
    }
  }

  private async run(tool: AnyDefinition, actor: AgentToolActor, input: Record<string, unknown>) {
    if (!actor.scopes.includes(tool.scope)) {
      const denied = new AgentScopeDeniedError(tool.scope);
      return toMcpToolResult(Result.fail(denied), undefined, () => ({ code: 403, error: denied.message }));
    }
    const result = await tool.handler({ actor, input });
    if (result.isSuccess && tool.audit) {
      const target = tool.audit(input, result.getValue());
      await this.audit.write({
        actorId: actor.actorId,
        oauthClientId: actor.oauthClientId,
        toolName: tool.name,
        nanobookId: target.nanobookId,
        documentId: target.documentId,
        requestId: crypto.randomUUID(),
      });
    }
    return tool.format === "text" ? toMcpTextResult(result) : toMcpToolResult(result);
  }
}
