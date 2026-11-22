import type { MarkdownBlockIssue } from "./ports/MarkdownBlockAdvisor";

/** Aviso legible para el agente sobre bloques inválidos; `undefined` si no hay ninguno. */
export function formatBlockIssues(issues: readonly MarkdownBlockIssue[]): string | undefined {
  if (issues.length === 0) return undefined;
  const lines = issues.map(({ block, line, path, message }) =>
    `- línea ${line} · ${block}${path ? ` · ${path}` : ""}: ${message}`,
  );
  return [
    `Aviso: el documento se guardó, pero ${issues.length} problema(s) en sus bloques impedirán mostrarlos bien:`,
    ...lines,
    "Corrígelos con update_document (usa el id y la revisión devueltos). Si dudas del formato, consulta get_markdown_blocks_guide.",
  ].join("\n");
}

/** Une los avisos presentes en un solo texto; `undefined` si no hay ninguno. */
export function joinNotes(...notes: ReadonlyArray<string | undefined>): string | undefined {
  const present = notes.filter((note): note is string => Boolean(note));
  return present.length > 0 ? present.join("\n\n") : undefined;
}
