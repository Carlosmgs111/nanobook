import type { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import { DocumentPath } from "../domain/DocumentPath";
import type { DocumentSourceCache } from "./DocumentSourceCache";

/** Lee un documento por su ruta, a través de la caché de fuentes. Sin autorización: la aplica `ReadDocument`. */
export class GetDocument {
  constructor(
    private readonly contentRepository: ContentRepository,
    private readonly sourceCache: DocumentSourceCache,
  ) {}

  async execute(nanobookId: string, documentPathValue: string): Promise<Document | null> {
    const pathResult = DocumentPath.create(documentPathValue);
    if (!pathResult.isSuccess) return null;

    const publicPath = pathResult.getValue().getPublicValue();
    const documentResult = await this.sourceCache.getOrLoad(
      nanobookId,
      publicPath,
      () => this.contentRepository.getByPublicPath(nanobookId, publicPath),
    );
    return documentResult.isSuccess ? documentResult.getValue() : null;
  }
}
