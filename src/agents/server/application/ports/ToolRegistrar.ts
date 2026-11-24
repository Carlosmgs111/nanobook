import type { z } from "zod";
import type { AgentToolDefinition } from "../../../../shared/server/agents/AgentToolDefinition";

/** Capacidad que reciben los módulos para dejar una herramienta disponible para los agentes (hoy, el servidor MCP). */
export interface ToolRegistrar {
  register<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>): void;
}
