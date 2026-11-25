import { z } from "zod";
import type { RegisterGuides, RegisterTools } from "../../../../agents/server";
import { Result } from "../../../../shared/domain/Result";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { type BlockRegistry, validateMarkdownBlocks } from "../../../shared";

const MARKDOWN_BLOCKS_GUIDE = `# Guía de los bloques de un documento

Un documento de nanobook es Markdown. Un **bloque** es una fence de código cuyo nombre es el tipo de bloque y cuyo contenido es YAML; el documento lo pinta como un componente (una ficha, un gráfico, una hoja de cálculo…). El nombre de la fence es el tipo: no escribas un campo \`kind\`.

## Reglas comunes

1. **El contenido cumple el esquema del bloque.** Un campo desconocido, un valor fuera de rango o un campo ausente invalida el bloque entero.
2. **El nombre de la fence es exacto.** Una fence con un nombre mal escrito (\`financial-chartt\`) no falla: se publica como código normal y el gráfico no aparece.
3. **Cada bloque tiene su guía** con las reglas y una plantilla válida: pídela con \`get_guide\` usando el nombre del bloque. \`get_guide\` sin tema lista las que existen.

## Flujo recomendado

1. Lee la guía de cada bloque que vayas a usar.
2. Escribe el documento con el análisis en Markdown normal y los bloques.
3. Llama a \`validate_markdown_blocks\` con el contenido y corrige cada problema que informe: indica la línea, el bloque y el campo. Repite hasta que no quede ninguno.
4. Guarda con \`create_document\` o \`update_document\` en un documento propio, nunca en el \`index\` (consulta la guía \`documents\`).
`;

/**
 * Autoría de bloques de Markdown: la guía común y la validación. Valida contra el registro de
 * bloques en cada llamada, así que cubre los de todas las extensiones registradas.
 */
export function registerRenderingAgentTools(
  tools: RegisterTools,
  guides: RegisterGuides,
  blocks: Pick<BlockRegistry, "blocks">,
) {
  guides.register({
    topic: "markdown-blocks",
    summary:
      "Qué es un bloque de Markdown (fence + YAML), reglas comunes y cómo validarlo antes de guardar. Léela antes de escribir cualquier bloque.",
    content: MARKDOWN_BLOCKS_GUIDE,
  });

  tools.register({
    name: "validate_markdown_blocks",
    description:
      "Comprueba los bloques de un contenido Markdown con las mismas reglas que usa la publicación, sin guardar nada. Devuelve `valid` y, por cada problema, la línea, el bloque, el campo y el motivo. Úsala antes de create_document o update_document y corrige todo lo que informe.",
    scope: AGENT_SCOPES.read,
    input: z.object({ content: z.string() }),
    handler: async ({ input }) => {
      const issues = validateMarkdownBlocks(input.content, blocks.blocks);
      return Result.ok({ valid: issues.length === 0, issues });
    },
  });
}
