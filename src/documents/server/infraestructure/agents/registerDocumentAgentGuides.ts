import type { RegisterGuides } from "../../../../agents/server";

const DOCUMENTS_GUIDE = `# Guía de documentos de un nanobook

Un documento tiene metadatos (\`path\`, \`title\`, \`description\`, \`tags\`…) y un \`content\` en Markdown. El \`path\` lo identifica dentro del nanobook.

## El documento índice: portada de su sección

Todo nanobook nace con un documento \`index\` (su id es \`root-<nanobookId>\`), y lo mismo vale para cualquier path que termine en \`/index\`. Su página muestra el título, la descripción y su cuerpo, y en el cuerpo la lista de los documentos que cuelgan de él aparece donde está el bloque \`index-list\`, una fence vacía:

\`\`\`\`markdown
\`\`\`index-list
\`\`\`
\`\`\`\`

**Nunca quites ese bloque**: sin él el índice no lista sus documentos. Úsalo como portada: como mucho una introducción breve antes del bloque; la información va en documentos propios.

- Al crear un nanobook, crea siempre además al menos un documento propio con \`create_document\` (por ejemplo con path \`resumen\`) y escribe en él todo el contenido.
- Si creas un índice (un path que termine en \`/index\`), su \`content\` debe incluir el bloque \`index-list\`.
- Usa \`update_document\` sobre un índice para ajustar su título, su descripción o su introducción, conservando el bloque \`index-list\`.

## Modificar un documento existente

Léelo antes con \`get_document\` y envía su \`id\` y su \`revision\` en \`update_document\`. Si la revisión cambió mientras tanto, vuelve a leerlo antes de reintentar.

## Bloques de datos

\`content\` admite bloques especiales (fences de código con YAML). Los financieros (perfil de empresa, métricas, gráficos, noticias, fuentes y precios) tienen sus guías: consulta \`financial-blocks\` y valida el contenido con \`validate_markdown_blocks\` antes de guardar.

## Regiones de la página (\`layout\`)

Cada documento declara en \`layout\` qué pieza ocupa cada región de su página (migas, navegación, tabla de contenidos…). Las piezas y regiones disponibles están en la guía \`layout\`. Al crear un documento sin \`layout\` se copia el de su índice o, si no hay índice, el layout por defecto. En \`update_document\`, omitir \`layout\` conserva el actual y \`layout: {}\` lo vacía.
`;

/** Guía de uso de los documentos para los agentes. */
export function registerDocumentAgentGuides(guides: RegisterGuides) {
  guides.register({
    topic: "documents",
    summary:
      "Cómo escribir y modificar documentos de un nanobook, y cómo el documento índice lista sus documentos con el bloque index-list. Léela antes de crear un nanobook o un documento.",
    content: DOCUMENTS_GUIDE,
  });
}
