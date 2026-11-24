import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";

/** Capacidad que reciben los módulos para dejar una guía de uso disponible para los agentes. */
export interface GuideRegistrar {
  register(guide: AgentGuideDefinition): void;
}
