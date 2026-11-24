import { Result } from "../../../../shared/domain/Result";
import { AgentToolError } from "../../../../shared/server/agents/AgentToolError";

export interface McpErrorResponse {
  readonly code: number;
  readonly error: string;
}

/** Traduce un error de dominio a la respuesta que ve el agente. */
export type McpErrorMapper = (error: unknown) => McpErrorResponse;

/** Un `AgentToolError` se entrega tal cual; cualquier otro fallo es inesperado y no revela detalles. */
const defaultMapError: McpErrorMapper = (error) =>
  error instanceof AgentToolError
    ? { code: error.code, error: error.message }
    : { code: 500, error: "La operación no pudo completarse" };

/**
 * Resultado de una herramienta como JSON. `notes` añade un segundo bloque de
 * texto solo si la operación salió bien; el primero conserva su forma para no
 * romper a los clientes que leen `documentId` o `revision` de él.
 */
export function toMcpToolResult(
  result: Result<unknown, unknown>,
  notes?: string,
  mapError: McpErrorMapper = defaultMapError,
) {
  if (result.isSuccess) {
    const content = [
      { type: "text" as const, text: JSON.stringify(result.getValue()) },
    ];
    if (notes) content.push({ type: "text" as const, text: notes });
    return { content };
  }

  return {
    content: [
      { type: "text" as const, text: JSON.stringify(mapError(result.getError())) },
    ],
    isError: true,
  };
}

/** Como `toMcpToolResult`, pero un valor de texto se entrega tal cual, sin comillas ni escapes. */
export function toMcpTextResult(
  result: Result<unknown, unknown>,
  notes?: string,
  mapError: McpErrorMapper = defaultMapError,
) {
  if (result.isSuccess && typeof result.getValue() === "string") {
    const content = [{ type: "text" as const, text: result.getValue() as string }];
    if (notes) content.push({ type: "text" as const, text: notes });
    return { content };
  }
  return toMcpToolResult(result, notes, mapError);
}
