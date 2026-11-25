/**
 * Contrato que un módulo entrega a `agents` para darle al agente instrucciones de uso a demanda.
 * Es solo texto: el agente lo consulta por tema cuando la tarea lo requiere.
 */
export interface AgentGuideDefinition {
  /** Identificador estable que el agente pide: "price-chart", "documents". */
  topic: string;
  /** Una línea que dice cuándo conviene leer la guía; es lo que aparece en el índice. */
  summary: string;
  /** Instrucciones en Markdown. */
  content: string;
}
