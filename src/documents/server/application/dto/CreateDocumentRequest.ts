export interface CreateDocumentRequest {
  id: string;
  path: string;
  title: string;
  description: string;
  content: string;
  author?: string;
  cover?: string;
  tags?: string[];
  draft?: boolean;
  position?: number;
  /** Declaración `layout` (región → piezas). Ausente: se copia la del índice padre o la por defecto. */
  layout?: unknown;
}
