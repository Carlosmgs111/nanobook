import type { Heading } from "./Heading";
import type { LayoutDeclaration } from "./layout/DocumentLayout";

export interface DocumentMetadata {
  /** Stable identity persisted with the document when available. */
  id?: string;
  title: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
  /** Stable Better Auth account identity that owns this document. */
  ownerId?: string;
  author?: string;
  cover?: string;
  tags?: string[];
  draft?: boolean | undefined;
  /**
   * Server-managed flag. Readers without write access must pass a password
   * challenge before the document is rendered. Never accepted from clients.
   */
  secured?: boolean;
  /** Declares an index document as the root of an independently navigable Nanobook. */
  nanobook?: boolean;
  position?: number;
  /** Qué pieza ocupa cada región del layout (forma del autor). Ausente: ninguna región. */
  layout?: LayoutDeclaration;
}

export interface Entry {
  /** Stable entity identity. */
  documentId: string;
  /** Monotonic SQL revision used for optimistic concurrency when available. */
  revision?: number;
  /** Mutable public/content path. */
  path: string;
  /** Whether the internal path represents a directory index. */
  isIndex: boolean;
  /** Hash of the current document state. */
  version: string;
  id: string;
  title: string;
  description: string;
  position: number;
  /** Public path of the parent, not a document identity. */
  parentPath?: string;
  rawFrontmatter: string;
  content: string;
  slug: string;
  headings: Heading[];
  metadata: DocumentMetadata;
}
