/**
 * Se entrega al cliente al iniciar la sesión. Es lo único que el agente sabe del servicio antes de
 * llamar a una herramienta, así que es breve: dice qué es Nanobook y remite a `get_guide`, donde
 * cada módulo publica sus instrucciones de uso que el agente consulta según la tarea.
 */
export const NANOBOOK_MCP_INSTRUCTIONS = `Nanobook organiza documentos Markdown dentro de nanobooks. Cada documento tiene metadatos (path, title, description, tags…) y un \`content\` en Markdown.

Antes de crear o escribir, consulta las instrucciones de uso con get_guide: sin tema lista las guías disponibles. Empieza por "documents" (y por "nanobooks" si vas a crear uno); si la conversación trata de datos financieros de una empresa (cifras, precios, noticias, fuentes), lee también "financial-blocks" y la guía de cada bloque que uses, y valida el contenido con validate_markdown_blocks antes de guardar.

El documento índice (\`index\`) es la portada de su sección: lista sus documentos donde declara el bloque \`index-list\`, que nunca debes quitar. Escribe la información en documentos propios (create_document), no en él.

Nunca inventes datos, fechas ni URLs: usa solo lo que obtuviste de tus fuentes en esta conversación, y cita la fuente en cada bloque. Los bloques son evidencia y contexto, no recomendaciones de inversión.

Para modificar un documento existente, léelo antes con get_document y envía su id y su revisión en update_document.`;
