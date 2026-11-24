import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";

/** Adaptador que deja una guía de uso disponible para los agentes. */
export interface GuideRegistrar {
  define(guide: AgentGuideDefinition): void;
}
