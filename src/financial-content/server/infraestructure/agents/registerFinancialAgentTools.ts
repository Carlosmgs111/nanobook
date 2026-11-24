import { z } from "zod";
import type { RegisterGuides, RegisterTools } from "../../../../agents/server";
import type { BlockRegistry } from "../../../../rendering/shared";
import { Result } from "../../../../shared/domain/Result";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import {
  type FinancialBlockName,
  financialBlockNotes,
  financialGuideExamples,
  financialRulesGuide,
  renderFinancialBlockGuide,
} from "../../../shared/guide/financialAuthoringGuide";
import { validateMarkdownBlocks } from "../../../shared/validation/validateMarkdownBlocks";

/**
 * Autoría de bloques financieros: una guía general y una por bloque, y la validación. Valida
 * contra el registro compartido en cada llamada, así que cubre también los bloques de otras
 * extensiones.
 */
export function registerFinancialAgentTools(
  tools: RegisterTools,
  guides: RegisterGuides,
  blocks: Pick<BlockRegistry, "blocks">,
) {
  const validate = (content: string) => validateMarkdownBlocks(content, blocks.blocks);

  guides.register({
    topic: "financial-blocks",
    summary:
      "Reglas, elección de bloque, flujo y errores frecuentes al escribir datos financieros (perfil, métricas, gráficos, noticias, fuentes, precios) en un documento. Léela antes de escribirlos.",
    content: financialRulesGuide,
  });
  for (const name of Object.keys(financialGuideExamples) as FinancialBlockName[]) {
    guides.register({
      topic: name,
      summary: financialBlockNotes[name].summary,
      content: renderFinancialBlockGuide(name),
    });
  }

  tools.register({
    name: "validate_markdown_blocks",
    description:
      "Comprueba los bloques de un contenido Markdown con las mismas reglas que usa la publicación, sin guardar nada. Devuelve `valid` y, por cada problema, la línea, el bloque, el campo y el motivo. Úsala antes de create_document o update_document y corrige todo lo que informe.",
    scope: AGENT_SCOPES.read,
    input: z.object({ content: z.string() }),
    handler: async ({ input }) => {
      const issues = validate(input.content);
      return Result.ok({ valid: issues.length === 0, issues });
    },
  });
}
