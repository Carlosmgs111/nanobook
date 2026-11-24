import type { RegisterGuides } from "../../agents/server";
import type { BlockRegistry } from "../../rendering/shared";
import { financialBlocks } from "../shared/blocks";
import { registerFinancialAgentGuides } from "./infraestructure/agents/registerFinancialAgentGuides";

export class FinancialContentServerModule {
  /**
   * Compone el módulo en el servidor: registra sus bloques en `blocks` (las mismas definiciones
   * que registra el Worker de la vista previa, que viven en `shared`) y sus guías de autoría en
   * `agents`.
   */
  static create(blocks: BlockRegistry, agentGuides: RegisterGuides): FinancialContentServerModule {
    blocks.register(financialBlocks);
    registerFinancialAgentGuides(agentGuides);
    return new FinancialContentServerModule();
  }
}
