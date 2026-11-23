import type { z } from "zod";
import type { AgentToolDefinition } from "../../../../shared/server/agents/AgentToolDefinition";

/** Adaptador que deja una herramienta disponible para los agentes (hoy, el servidor MCP). */
export interface ToolRegistrar {
  define<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>): void;
}
