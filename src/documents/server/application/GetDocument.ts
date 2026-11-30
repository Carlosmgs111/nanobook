import type { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import type { ProxyParser } from "./ProxyParser";
import { DocumentPath } from "../domain/DocumentPath";
import type { DocumentSourceCache } from "./DocumentSourceCache";

export class GetDocument {
  constructor(
    private contentRepository: ContentRepository,
    private parseProxy: ProxyParser,
    private readonly sourceCache: DocumentSourceCache,
  ) {}

  async execute(nanobookId: string, documentPathValue: string): Promise<Document | null> {
    return (await this.executeChain(nanobookId, documentPathValue))?.resolved ?? null;
  }

  /** El documento almacenado y su versión con proxies resueltos, en una sola lectura. */
  async executeChain(
    nanobookId: string,
    documentPathValue: string,
  ): Promise<{ raw: Document; resolved: Document } | null> {
    const raw = await this.executeRaw(nanobookId, documentPathValue);
    if (!raw) return null;
    const [resolved] = await this.parseProxy.parseProxies(nanobookId, [raw]);
    return { raw, resolved };
  }

  async executeRaw(nanobookId: string, documentPathValue: string): Promise<Document | null> {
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
