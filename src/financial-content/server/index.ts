import type { RegisterGuides } from "../../agents/server";
import type { BlockRegistry } from "../../rendering/shared";
import { FinancialContentModule } from "../browser";
import { registerFinancialAgentGuides } from "./infraestructure/agents/registerFinancialAgentGuides";

export class FinancialContentServerModule {
  /**
   * Compone el módulo en el servidor: registra sus bloques en `blocks` (los mismos que registra
   * el Worker de la vista previa) y sus guías de autoría en `agents`.
   */
  static create(blocks: BlockRegistry, agentGuides: RegisterGuides): FinancialContentServerModule {
    FinancialContentModule.create(blocks);
    registerFinancialAgentGuides(agentGuides);
    return new FinancialContentServerModule();
  }
}
