export interface DocumentInput {
  id?: string;
  expectedRevision?: number;
  path: string;
  title: string;
  description: string;
  content: string;
  author?: string;
  cover?: string;
  tags?: string[];
  draft?: boolean;
  position?: number;
  /**
   * Declaración `layout` tal como llega (se valida al escribir). Ausente al actualizar: se conserva la
   * guardada; `{}` la vacía.
   */
  layout?: unknown;
}
