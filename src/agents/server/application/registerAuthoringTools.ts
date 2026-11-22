import { z } from "zod";
import { Result } from "../../../shared/domain/Result";
import { AGENT_SCOPES, type AgentToolRegistry } from "../../../shared/server/agents/AgentToolRegistry";
import { formatBlockIssues, joinNotes } from "../infrastructure/mcp/McpToolResult";
import { indexBodyWarning } from "./indexDocumentAdvice";
import type { MarkdownBlockAdvisor } from "./ports/MarkdownBlockAdvisor";

/**
 * Herramientas de autoría que son de `agents` y no de un módulo: la guía y la validación de
 * bloques, y los avisos que acompañan a un guardado de `create_document`/`update_document`
 * (bloques inválidos y cuerpo escrito en un índice). Los avisos revisan el contenido que el
 * propio agente envía, así que no requieren un permiso adicional.
 */
export function registerAuthoringTools(registry: AgentToolRegistry, blocks: MarkdownBlockAdvisor) {
  registry.define({
    name: "get_markdown_blocks_guide",
    description:
      "Devuelve la guía para escribir bloques financieros (perfil de empresa, métricas, gráficos, noticias, fuentes y gráfico de precios) dentro de `content`: reglas, cuándo usar cada uno y plantillas válidas. Llámala antes de escribir datos financieros en un documento.",
    scope: AGENT_SCOPES.read,
    input: z.object({}),
    format: "text",
    handler: async () => Result.ok(blocks.guide()),
  });
  registry.define({
    name: "validate_markdown_blocks",
    description:
      "Comprueba los bloques de un contenido Markdown con las mismas reglas que usa la publicación, sin guardar nada. Devuelve `valid` y, por cada problema, la línea, el bloque, el campo y el motivo. Úsala antes de create_document o update_document y corrige todo lo que informe.",
    scope: AGENT_SCOPES.read,
    input: z.object({ content: z.string() }),
    handler: async ({ input }) => {
      const issues = blocks.validate(input.content);
      return Result.ok({ valid: issues.length === 0, issues });
    },
  });
  registry.decorate({
    tools: ["create_document", "update_document"],
    notes: (input) => {
      const path = String(input.path ?? "");
      const content = String(input.content ?? "");
      return joinNotes(formatBlockIssues(blocks.validate(content)), indexBodyWarning(path, content));
    },
  });
}
