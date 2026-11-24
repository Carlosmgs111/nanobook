import type { AgentGuideDefinition } from "../../../shared/server/agents/AgentGuideDefinition";
import type { GuideRegistrar } from "./ports/GuideRegistrar";

/** Capacidad que los módulos reciben para exponer sus guías de uso a los agentes. */
export class RegisterGuides {
  constructor(private readonly registrar: GuideRegistrar) {}

  register(guide: AgentGuideDefinition) {
    this.registrar.define(guide);
  }
}
