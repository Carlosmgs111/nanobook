import { z } from "zod";
import type { BlockRegistry } from "../../../../rendering/shared";
import { Result } from "../../../../shared/domain/Result";
import type { RegisterTools } from "../../../../agents/server";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { financialAuthoringGuide } from "../../../shared/guide/financialAuthoringGuide";
import { validateMarkdownBlocks } from "../../../shared/validation/validateMarkdownBlocks";

/**
 * Herramientas de autoría de bloques: la guía y la validación. Valida contra el registro
 * compartido en cada llamada, así que cubre también los bloques de otras extensiones.
 */
export function registerFinancialAgentTools(tools: RegisterTools, blocks: Pick<BlockRegistry, "blocks">) {
  const validate = (content: string) => validateMarkdownBlocks(content, blocks.blocks);

  tools.register({
    name: "get_markdown_blocks_guide",
    description:
      "Devuelve la guía para escribir bloques financieros (perfil de empresa, métricas, gráficos, noticias, fuentes y gráfico de precios) dentro de `content`: reglas, cuándo usar cada uno y plantillas válidas. Llámala antes de escribir datos financieros en un documento.",
    scope: AGENT_SCOPES.read,
    input: z.object({}),
    format: "text",
    handler: async () => Result.ok(financialAuthoringGuide),
  });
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
