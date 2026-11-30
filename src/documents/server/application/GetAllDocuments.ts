import type { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import type { ProxyParser } from "./ProxyParser";

export class GetAllDocuments {
  constructor(
    private repository: ContentRepository,
    private proxyResolver: ProxyParser,
  ) {}

  async execute(nanobookId: string): Promise<Document[]> {
    return (await this.executeChain(nanobookId)).map(({ resolved }) => resolved);
  }

  /** Cada documento almacenado junto a su versión con proxies resueltos; `[]` si el repositorio falla. */
  async executeChain(nanobookId: string): Promise<Array<{ raw: Document; resolved: Document }>> {
    const listed = await this.repository.list(nanobookId);
    if (!listed.isSuccess) return [];

    const raw = listed.getValue();
    const resolved = await this.proxyResolver.parseProxies(nanobookId, raw);
    return raw.map((document, index) => ({ raw: document, resolved: resolved[index] }));
  }
}
