import type { RegisterGuides } from "../../../../agents/server";

const FENCE = "```";

/** Ejemplos de los bloques de hojas: una prueba comprueba que cumplen los esquemas reales. */
export const spreadsheetGuideExamples = {
  spreadsheet: `title: Ventas por región (millones de COP)
columns: [Región, Enero, Febrero, Marzo]
readOnly: true
rows:
  - [Norte, 120, 135, 128]
  - [Este, 76, 80, null]`,
  "spreadsheet-totals": `title: Resumen por mes
columns: [Región, Enero, Febrero, Marzo]
functions: [sum, average, max]
rows:
  - [Norte, 120, 135, 128]
  - [Este, 76, 80, null]`,
} as const;

export type SpreadsheetBlockName = keyof typeof spreadsheetGuideExamples;

const cellRules = [
  "- Una celda es texto (hasta 500 caracteres), un número o `null` para vacía. Los números van sin comillas y con punto decimal: `1200.5`, no `'1.200,5'` (eso es texto y no se suma).",
  "- Las fechas se escriben como texto.",
  "- Hasta 26 columnas y 200 filas; cada fila tiene entre 1 y 26 celdas.",
  "- `columns` son etiquetas no vacías de hasta 60 caracteres. No admite claves que no estén en la plantilla.",
].join("\n");

function render(name: SpreadsheetBlockName, intro: string, rules: string) {
  return [
    intro,
    "",
    "Plantilla:",
    "",
    FENCE + name,
    spreadsheetGuideExamples[name],
    FENCE,
    "",
    "Reglas:",
    rules,
    "",
    "Valida el contenido con validate_markdown_blocks antes de guardarlo.",
  ].join("\n");
}

/** Guías de autoría de los bloques de hojas de cálculo: `spreadsheet` y `spreadsheet-totals`. */
export function registerSpreadsheetAgentGuides(guides: RegisterGuides) {
  guides.register({
    topic: "spreadsheet",
    summary: "Tabla ordenable con celdas de texto y números, de solo lectura o editable por el lector: plantilla de `spreadsheet`.",
    content: render(
      "spreadsheet",
      "Una tabla de hasta 200 filas que el lector puede ordenar por columna.",
      [
        cellRules,
        "- `title` y `columns` son opcionales; sin `columns` las columnas se rotulan A, B, C…",
        "- `readOnly` es `true` por defecto. Con `false` el lector con permiso de escritura puede editar celdas y guardarlas en el documento; no puede añadir ni quitar filas.",
        "- Las celdas editadas se guardan en el documento: no pongas `readOnly: false` en hojas de datos que el lector no deba tocar.",
      ].join("\n"),
    ),
  });
  guides.register({
    topic: "spreadsheet-totals",
    summary: "Totales por columna (suma, promedio, mínimo, máximo, recuento) calculados al publicar: plantilla de `spreadsheet-totals`.",
    content: render(
      "spreadsheet-totals",
      "Muestra una fila de totales por columna calculada en el servidor, sin JavaScript en el navegador.",
      [
        cellRules,
        "- `columns` es obligatorio.",
        "- `functions` admite `sum`, `average`, `min`, `max`, `count` (por defecto `[sum]`).",
        "- Solo cuentan las celdas numéricas: el texto y las vacías se ignoran, y una columna sin números no muestra total (`count` da 0).",
        "- El bloque lleva sus propios datos: no lee otra hoja del documento. Si quieres la tabla y sus totales, repite las filas en ambos bloques.",
      ].join("\n"),
    ),
  });
}
