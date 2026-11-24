import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import type { GuideReader } from "../../application/ports/GuideReader";
import type { GuideRegistrar } from "../../application/ports/GuideRegistrar";

/** Catálogo de guías en memoria: se llena al componer la aplicación y se lee en cada consulta. */
export class InMemoryGuideCatalog implements GuideRegistrar, GuideReader {
  private readonly guides = new Map<string, AgentGuideDefinition>();

  register(guide: AgentGuideDefinition): void {
    if (this.guides.has(guide.topic)) {
      throw new Error(`La guía de agente ya está registrada: ${guide.topic}`);
    }
    this.guides.set(guide.topic, guide);
  }

  list() {
    return [...this.guides.values()].map(({ topic, summary }) => ({ topic, summary }));
  }

  find(topic: string) {
    return this.guides.get(topic);
  }
}
