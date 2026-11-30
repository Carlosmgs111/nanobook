import type { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";

export class GetAllDocuments {
  constructor(private readonly repository: ContentRepository) {}

  /** Los documentos del nanobook; `[]` si el repositorio falla. */
  async execute(nanobookId: string): Promise<Document[]> {
    const listed = await this.repository.list(nanobookId);
    return listed.isSuccess ? listed.getValue() : [];
  }
}
