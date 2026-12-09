export interface UpdateDocumentRequest {
  expectedRevision?: number;
  path: string;
  title: string;
  description: string;
  content: string;
  /** Identity and audit fields are server-controlled on update. */
  cover?: string;
  tags?: string[];
  draft?: boolean;
  position?: number;
  /** Declaración `layout` (región → piezas). Ausente al actualizar: se conserva la guardada. */
  layout?: unknown;
}
