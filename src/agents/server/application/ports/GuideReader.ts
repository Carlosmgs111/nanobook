import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";

export interface GuideSummary {
  topic: string;
  summary: string;
}

/** Lectura de las guías registradas. */
export interface GuideReader {
  list(): readonly GuideSummary[];
  find(topic: string): AgentGuideDefinition | undefined;
}
