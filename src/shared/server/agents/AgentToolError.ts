import type { z } from "zod";
import { Result } from "../../domain/Result";
import type { AgentToolDefinition } from "./AgentToolDefinition";

/** Error que una herramienta decide entregar tal cual al agente, con su código y su mensaje. */
export class AgentToolError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
    this.name = "AgentToolError";
  }
}

/** Traduce un error de un módulo a `AgentToolError`; devuelve `undefined` si no lo reconoce. */
export type AgentToolErrorTranslator = (error: unknown) => AgentToolError | undefined;

/** Lo que un módulo usa para exponer una herramienta; coincide con la capacidad `register` de `agents`. */
export interface AgentToolRegistration {
  register<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>): void;
}

/**
 * Registra las herramientas con sus fallos traducidos: si el handler falla con un error que
 * `translate` reconoce, el agente recibe ese `AgentToolError`; el resto sigue siendo un fallo
 * inesperado (500 genérico), sin detalles internos.
 */
export function withToolErrors(tools: AgentToolRegistration, translate: AgentToolErrorTranslator): AgentToolRegistration {
  return {
    register: (tool) =>
      tools.register({
        ...tool,
        handler: async (call) => {
          const result = await tool.handler(call);
          if (result.isSuccess) return result;
          const error = result.getError();
          return Result.fail(translate(error) ?? error);
        },
      }),
  };
}
