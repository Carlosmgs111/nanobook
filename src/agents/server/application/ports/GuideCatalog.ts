import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";

export interface GuideSummary {
  topic: string;
  summary: string;
}

/** Catálogo de guías de uso: los módulos las registran y `get_guide` las consulta. */
export interface GuideCatalog {
  list(): readonly GuideSummary[];
  find(topic: string): AgentGuideDefinition | undefined;
  register(guide: AgentGuideDefinition): void;
}
