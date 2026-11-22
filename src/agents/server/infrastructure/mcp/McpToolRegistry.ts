import type { McpServer } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { Result } from "../../../../shared/domain/Result";
import type {
  AgentErrorMapper,
  AgentToolActor,
  AgentToolDecoration,
  AgentToolDefinition,
  AgentToolRegistry,
} from "../../../../shared/server/agents/AgentToolRegistry";
import { joinNotes } from "../../application/blockNotes";
import { AgentScopeDeniedError } from "../../application/errors";
import type { AgentAuditWriter } from "../../application/ports/AgentAuditWriter";
import { baseErrorMapper } from "./baseErrorMapper";
import { toMcpTextResult, toMcpToolResult } from "./McpToolResult";

type AnyDefinition = AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>;

/**
 * Implementa el contrato `AgentToolRegistry` sobre `@modelcontextprotocol`.
 * Envuelve cada herramienta con scope, auditoría, mapeo de errores y formato de
 * resultado; los módulos solo declaran el `handler`.
 */
export class McpToolRegistry implements AgentToolRegistry {
  private readonly definitions: AnyDefinition[] = [];
  private readonly mappers: AgentErrorMapper[] = [baseErrorMapper];
  private readonly decorations: AgentToolDecoration[] = [];

  constructor(private readonly audit: AgentAuditWriter) {}

  define<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>) {
    if (this.definitions.some((known) => known.name === tool.name)) {
      throw new Error(`La herramienta de agente ya está registrada: ${tool.name}`);
    }
    this.definitions.push(tool as unknown as AnyDefinition);
  }

  mapErrors(mapper: AgentErrorMapper) {
    this.mappers.push(mapper);
  }

  decorate(decoration: AgentToolDecoration) {
    this.decorations.push(decoration);
  }

  /** Registra todas las herramientas en el servidor nuevo de una solicitud. */
  mount(server: McpServer, actor: AgentToolActor) {
    const known = new Set(this.definitions.map((tool) => tool.name));
    for (const { tools } of this.decorations) {
      const unknown = tools.filter((name) => !known.has(name));
      if (unknown.length > 0) {
        throw new Error(`Una decoración nombra herramientas de agente no definidas: ${unknown.join(", ")}`);
      }
    }
    for (const tool of this.definitions) {
      server.registerTool(
        tool.name,
        { description: tool.description, inputSchema: tool.input },
        async (input: Record<string, unknown>) => this.run(tool, actor, input),
      );
    }
  }

  private mapError = (error: unknown) => {
    for (const mapper of this.mappers) {
      const mapped = mapper(error);
      if (mapped) return mapped;
    }
    return { code: 500, error: "La operación no pudo completarse" };
  };

  private async run(tool: AnyDefinition, actor: AgentToolActor, input: Record<string, unknown>) {
    if (!actor.scopes.includes(tool.scope)) {
      return toMcpToolResult(Result.fail(new AgentScopeDeniedError(tool.scope)), undefined, this.mapError);
    }
    const result = await tool.handler({ actor, input });
    if (!result.isSuccess) return toMcpToolResult(result, undefined, this.mapError);
    if (tool.audit) {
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
    const notes = joinNotes(
      ...this.decorations.filter((d) => d.tools.includes(tool.name)).map((d) => d.notes(input)),
    );
    return tool.format === "text"
      ? toMcpTextResult(result, notes, this.mapError)
      : toMcpToolResult(result, notes, this.mapError);
  }
}
