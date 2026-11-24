/**
 * Se entrega al cliente al iniciar la sesión. Es lo único que el agente sabe
 * del servicio antes de llamar a una herramienta, así que debe decirle que los
 * bloques financieros existen y cómo usarlos sin inventar datos.
 */
export const NANOBOOK_MCP_INSTRUCTIONS = `Nanobook organiza documentos Markdown dentro de nanobooks. Cada documento tiene metadatos (path, title, description, tags…) y un \`content\` en Markdown.

El documento índice no muestra contenido. Todo nanobook nace con un documento \`index\` (su id es \`root-<nanobookId>\`) y lo mismo vale para cualquier path que termine en \`/index\`: su página solo muestra el título, la descripción y la lista de los documentos que cuelgan de él, y NO muestra su cuerpo. Nunca pongas información ahí. Al crear un nanobook, crea siempre además al menos un documento propio con create_document (por ejemplo con path \`resumen\`) y escribe en él todo el contenido; usa update_document sobre el índice solo para ajustar su título y su descripción.

Si la conversación trata de datos financieros de una empresa (cifras, precios, noticias, fuentes), preséntalos con los bloques especiales de nanobook en vez de tablas improvisadas. Sigue este orden:
1. Llama a get_guide con el tema "financial-blocks" para conocer las reglas y, después, a get_guide con el nombre de cada bloque que vayas a usar para ver su plantilla exacta (get_guide sin tema lista las guías).
2. Escribe el contenido con el análisis en Markdown y los bloques.
3. Llama a validate_markdown_blocks y corrige todo lo que informe.
4. Guarda con create_document o update_document.

Nunca inventes datos, fechas ni URLs: usa solo lo que obtuviste de tus fuentes en esta conversación, y cita la fuente en cada bloque. Los bloques son evidencia y contexto, no recomendaciones de inversión.

Para modificar un documento existente, léelo antes con get_document y envía su id y su revisión en update_document.`;
