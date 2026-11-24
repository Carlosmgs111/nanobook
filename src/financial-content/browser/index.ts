import type { BlockRegistry } from "../../rendering/shared";
import { financialBlocks } from "../shared/blocks";

export class FinancialContentModule {
  /** Registra sus bloques en `blocks`: solo existen en la aplicación que compone este módulo. */
  static create(blocks: BlockRegistry): FinancialContentModule {
    blocks.register(financialBlocks);
    return new FinancialContentModule();
  }
}
