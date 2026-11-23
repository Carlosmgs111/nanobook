import type { z } from "zod";
import type { AgentToolDefinition } from "../../../shared/server/agents/AgentToolDefinition";
import type { ToolRegistrar } from "./ports/ToolRegistrar";

/** Capacidad que los módulos reciben para exponer sus herramientas a los agentes. */
export class RegisterTools {
  constructor(private readonly registrar: ToolRegistrar) {}

  register<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>) {
    this.registrar.define(tool);
  }
}
