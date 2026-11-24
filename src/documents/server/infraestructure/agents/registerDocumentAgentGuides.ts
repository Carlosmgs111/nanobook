import type { RegisterGuides } from "../../../../agents/server";

const DOCUMENTS_GUIDE = `# Guía de documentos de un nanobook

Un documento tiene metadatos (\`path\`, \`title\`, \`description\`, \`tags\`…) y un \`content\` en Markdown. El \`path\` lo identifica dentro del nanobook.

## El documento índice no muestra contenido

Todo nanobook nace con un documento \`index\` (su id es \`root-<nanobookId>\`), y lo mismo vale para cualquier path que termine en \`/index\`. Su página solo muestra el título, la descripción y la lista de los documentos que cuelgan de él: **no muestra su cuerpo**. Nunca pongas información ahí.

- Al crear un nanobook, crea siempre además al menos un documento propio con \`create_document\` (por ejemplo con path \`resumen\`) y escribe en él todo el contenido.
- Usa \`update_document\` sobre el índice solo para ajustar su título y su descripción.

## Modificar un documento existente

Léelo antes con \`get_document\` y envía su \`id\` y su \`revision\` en \`update_document\`. Si la revisión cambió mientras tanto, vuelve a leerlo antes de reintentar.

## Bloques de datos

\`content\` admite bloques especiales (fences de código con YAML). Los financieros (perfil de empresa, métricas, gráficos, noticias, fuentes y precios) tienen sus guías: consulta \`financial-blocks\` y valida el contenido con \`validate_markdown_blocks\` antes de guardar.
`;

/** Guía de uso de los documentos para los agentes. */
export function registerDocumentAgentGuides(guides: RegisterGuides) {
  guides.register({
    topic: "documents",
    summary:
      "Cómo escribir y modificar documentos de un nanobook, y por qué el documento índice no muestra contenido. Léela antes de crear un nanobook o un documento.",
    content: DOCUMENTS_GUIDE,
  });
}
