import { z } from "zod";
import type { AgentGuideDefinition } from "../../shared/server/agents/AgentGuideDefinition";
import type { LayoutPieceRegistry } from "./LayoutPieceRegistry";
import { LAYOUT_REGIONS, LAYOUT_REGION_CARDINALITY } from "./regions";

function describeProps(schema: z.ZodType<unknown>): string {
  const json = z.toJSONSchema(schema) as { properties?: Record<string, unknown> };
  const properties = Object.keys(json.properties ?? {});
  return properties.length === 0 ? "sin props" : `props: \`${JSON.stringify(json.properties)}\``;
}

/** Guía `layout` para los agentes, generada desde las piezas registradas al componer. */
export function layoutPiecesGuide(registry: LayoutPieceRegistry): AgentGuideDefinition {
  const regions = LAYOUT_REGIONS.map(
    (region) => `- \`${region}\`: ${LAYOUT_REGION_CARDINALITY[region] === "one" ? "una pieza" : "varias piezas"}`,
  ).join("\n");
  const pieces = registry.pieces
    .filter((piece) => !piece.hidden)
    .map((piece) => `- \`${piece.name}\`${piece.label ? ` (${piece.label})` : ""}: ${piece.regions.join(", ")} · ${describeProps(piece.props)}`)
    .join("\n");
  return {
    topic: "layout",
    summary: "Qué piezas puede ubicar un documento en las regiones de su página (clave `layout` del frontmatter).",
    content: `# Layout de un documento

La clave \`layout\` de un documento dice qué pieza ocupa cada región de su página. Una región que no aparece queda vacía.

\`\`\`yaml
layout:
  header-bottom: [breadcrumb]
  left-side: [navigation]
  right-side: [toc]
\`\`\`

Una pieza se escribe por su nombre o, si tiene props, como \`{ nombre: { …props } }\`.

## Regiones
${regions}

## Piezas
${pieces || "- (ninguna registrada)"}

Al crear un documento sin \`layout\` se copia el de su índice o, si no hay índice, el layout por defecto. Al actualizarlo, omitir \`layout\` conserva el actual; \`layout: {}\` lo vacía.
`,
  };
}
