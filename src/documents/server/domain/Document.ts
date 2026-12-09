import { Result } from "../../../shared/domain/Result";
import { DocumentId } from "./DocumentId";
import type { DocumentMetadata, Entry } from "./types";
import { hashString } from "./hash";
import type { DocumentParser } from "./ports/DocumentParser";
import {
  InvalidDocumentError,
  InvalidDocumentIdError,
} from "./errors";
import type { Heading } from "./Heading";
import { DocumentPath } from "./DocumentPath";
import { DocumentLayout } from "./layout/DocumentLayout";

const NEW_DOCUMENT_TEMPLATE = `---
id: "<%= id %>"
title: "<%= title %>"
description: "<%= description %>"
createdAt: <%= createdAt %>
updatedAt: <%= updatedAt %>
<%= ownerLine %>author: "<%= author %>"
tags: []
draft: false
<%= nanobookLine %>position: 0
<%= layoutBlock %>---
`;

export class Document {
  private parser: DocumentParser | null;
  /** Stable identity. */
  private documentId: DocumentId;
  private revision: number;
  private path: DocumentPath;
  private content: string;
  private metadata: DocumentMetadata;
  private rawFrontmatter: string;

  private constructor(
    path: DocumentPath,
    overrides: Partial<DocumentMetadata> & {
      title: string;
      description: string;
    },
    body: string = "",
    parser: DocumentParser | null = null,
    documentId: DocumentId,
    rawFrontmatter?: string,
    revision = 1,
  ) {
    const now = new Date();
    this.parser = parser;
    this.path = path;
    this.documentId = documentId;
    this.revision = revision;
    this.content = body;
    const createdAt = overrides.createdAt ?? now;
    const updatedAt = overrides.updatedAt ?? createdAt;
    this.metadata = Document.toDocumentMetadata(
      {
        title: overrides.title,
        id: this.documentId.getValue(),
        description: overrides.description,
        createdAt,
        updatedAt,
        ownerId: overrides.ownerId,
        author: overrides.author ?? "Nanobook",
        tags: overrides.tags ?? [],
        cover: overrides.cover,
        draft: overrides.draft ?? false,
        secured: overrides.secured,
        nanobook: overrides.nanobook ?? false,
        position: overrides.position ?? 0,
        layout: overrides.layout,
      }
    );
    this.rawFrontmatter =
      rawFrontmatter ??
      this.interpolateTemplate(NEW_DOCUMENT_TEMPLATE, {
        id: this.documentId.getValue(),
        title: this.metadata.title,
        description: this.metadata.description,
        createdAt: this.metadata.createdAt.toISOString(),
        updatedAt: this.metadata.updatedAt.toISOString(),
        ownerLine: this.metadata.ownerId
          ? `ownerId: "${this.metadata.ownerId}"\n`
          : "",
        nanobookLine: this.metadata.nanobook ? "nanobook: true\n" : "",
        author: this.metadata.author || "",
        layoutBlock: this.metadata.layout === undefined
          ? ""
          : this.getLayout().toFrontmatterYaml(),
      });
  }

  static create(
    pathValue: string,
    data: DocumentMetadata,
    body: string = "",
    parser: DocumentParser | null = null,
    rawFrontmatter?: string,
    documentIdValue?: string,
    revision?: number,
  ): Result<
    InvalidDocumentError | InvalidDocumentIdError,
    Document
  > {
    const pathResult = DocumentPath.create(pathValue);
    if (!pathResult.isSuccess) {
      return Result.fail(pathResult.getError());
    }
    const path = pathResult.getValue();
    if (data.nanobook === true && !path.isIndex()) {
      return Result.fail(
        new InvalidDocumentError(
          pathValue,
          "A nanobook can only be marked on an index document"
        )
      );
    }
    const identityValue = data.id ?? documentIdValue;
    if (!identityValue) {
      return Result.fail(new InvalidDocumentIdError(path.getInternalValue()));
    }
    const documentIdResult = DocumentId.create(identityValue);
    if (!documentIdResult.isSuccess) return Result.fail(documentIdResult.getError());
    try {
      return Result.ok(
        new Document(
          path,
          data,
          body,
          parser,
          documentIdResult.getValue(),
          rawFrontmatter,
          revision,
        )
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return Result.fail(new InvalidDocumentError(pathValue, message));
    }
  }

  async computeContentHash(): Promise<string> {
    return await hashString(this.content);
  }

  getDocumentId(): DocumentId {
    return this.documentId;
  }
  getRevision(): number {
    return this.revision;
  }
  getPath(): string {
    return this.path.getInternalValue();
  }
  getPublicPath(): string {
    return this.path.getPublicValue();
  }
  isIndex(): boolean {
    return this.path.isIndex();
  }
  getDocumentPath(): DocumentPath {
    return this.path;
  }
  moveTo(pathValue: string): Result<InvalidDocumentError | InvalidDocumentIdError, Document> {
    return Document.create(
      pathValue,
      this.metadata,
      this.content,
      this.parser,
      undefined,
      this.getDocumentId().getValue(),
      this.revision,
    );
  }

  withRevision(revision: number): Result<InvalidDocumentError | InvalidDocumentIdError, Document> {
    return Document.create(
      this.getPath(),
      this.metadata,
      this.content,
      this.parser,
      this.rawFrontmatter,
      this.getDocumentId().getValue(),
      revision,
    );
  }
  withSecured(
    secured: boolean,
    updatedAt: Date,
  ): Result<InvalidDocumentError | InvalidDocumentIdError, Document> {
    return Document.create(
      this.getPath(),
      { ...this.metadata, secured: secured ? true : undefined, updatedAt },
      this.content,
      this.parser,
      undefined,
      this.getDocumentId().getValue(),
      this.revision,
    );
  }

  /**
   * Copia apta para mostrarse a quien aún no superó el desafío: conserva
   * identidad, path, título, revisión, el candado y la estructura (posición,
   * borrador, raíz de nanobook, layout); nada que describa el contenido ni a su autor.
   */
  redacted(): Document {
    return Document.create(
      this.getPath(),
      {
        id: this.documentId.getValue(),
        title: this.getTitle(),
        description: "",
        createdAt: this.metadata.createdAt,
        updatedAt: this.metadata.updatedAt,
        secured: this.metadata.secured,
        draft: this.metadata.draft,
        position: this.getPosition(),
        nanobook: this.metadata.nanobook,
        layout: this.metadata.layout,
      },
      "",
      null,
      undefined,
      this.documentId.getValue(),
      this.revision,
    ).getValue();
  }
  getTitle(): string {
    return this.metadata.title;
  }
  getDescription(): string {
    return this.metadata.description;
  }
  getPosition(): number {
    return this.metadata.position ?? 0;
  }
  /** Su layout como objeto de valor; vacío si no declara ninguno o si lo guardado no se puede leer. */
  getLayout(): DocumentLayout {
    const parsed = DocumentLayout.parse(this.metadata.layout);
    return parsed.isSuccess ? parsed.getValue() : DocumentLayout.empty();
  }
  getParentPath(): DocumentPath | null {
    return this.path.getParentPath();
  }
  getMetadata(): DocumentMetadata {
    return structuredClone(this.metadata);
  }
  getRawFrontmatter(): string {
    return this.rawFrontmatter;
  }
  getContent(): string {
    return this.content;
  }
  getSlug(): string {
    return this.path.getPublicValue();
  }
  getHeadings(): Heading[] {
    if (!this.parser) return [];
    return this.parser.parseDocument(this).headings;
  }
  parse(): Entry {
    return {
      documentId: this.getDocumentId().getValue(),
      revision: this.revision,
      path: this.getPath(),
      isIndex: this.isIndex(),
      version: "",
      id: this.getDocumentId().getValue(),
      title: this.getTitle(),
      description: this.getDescription(),
      position: this.getPosition(),
      parentPath: this.getParentPath()?.getPublicValue(),
      metadata: this.getMetadata(),
      rawFrontmatter: this.rawFrontmatter,
      content: this.content,
      slug: this.getSlug(),
      headings: this.getHeadings(),
    };
  }

  private interpolateTemplate(
    template: string,
    values: Record<string, string>
  ): string {
    return template.replace(/<%=\s*(\w+)\s*%>/g, (_, key) => values[key] ?? "");
  }

  private static assertRequiredField<T>(
    value: T | undefined,
    field: string,
    documentId: string
  ): T {
    if (value === undefined || value === null) {
      throw new Error(
        `Missing required field "${field}" in document "${documentId}"`
      );
    }
    return value;
  }

  private static toDocumentMetadata(data: DocumentMetadata): DocumentMetadata {
    const documentId = data.id ?? "unknown";
    return {
      id: data.id,
      title: this.assertRequiredField(
        data.title as string,
        "title",
        documentId
      ),
      description: this.assertRequiredField(
        data.description as string,
        "description",
        documentId
      ),
      createdAt: this.assertRequiredField(
        data.createdAt as Date,
        "createdAt",
        documentId
      ),
      updatedAt: this.assertRequiredField(
        data.updatedAt as Date,
        "updatedAt",
        documentId
      ),
      ownerId: data.ownerId,
      author: this.assertRequiredField(
        data.author as string,
        "author",
        documentId
      ),
      tags: (data.tags as string[]) ?? [],
      cover: data.cover as string | undefined,
      draft: (data.draft as boolean) ?? false,
      secured: data.secured === true ? true : undefined,
      nanobook: (data.nanobook as boolean) ?? false,
      position: (data.position as number) ?? 0,
      layout: data.layout === undefined ? undefined : structuredClone(data.layout),
    };
  }
}
