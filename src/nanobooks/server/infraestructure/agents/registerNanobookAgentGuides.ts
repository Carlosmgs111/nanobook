import type { RegisterGuides } from "../../../../agents/server";

const NANOBOOKS_GUIDE = `# Guía de nanobooks

Un nanobook agrupa documentos Markdown. Tiene \`id\`, \`slug\`, nombre y visibilidad.

## Crear un nanobook

1. \`create_nanobook\` con su nombre. Si no indicas visibilidad, usa \`private\`.
2. El nanobook nace solo con un documento índice (\`index\`), que solo lista sus documentos (bloque \`index-list\`). Crea después, siempre, al menos un documento propio con \`create_document\` y escribe ahí la información. Consulta la guía \`documents\`.

## Modificarlo

\`update_nanobook\` cambia solo el nombre, el slug o la visibilidad. El contenido está en sus documentos, no en el nanobook.
`;

/** Guía de uso de los nanobooks para los agentes. */
export function registerNanobookAgentGuides(guides: RegisterGuides) {
  guides.register({
    topic: "nanobooks",
    summary: "Cómo crear y modificar un nanobook, y qué hacer justo después de crearlo.",
    content: NANOBOOKS_GUIDE,
  });
}
