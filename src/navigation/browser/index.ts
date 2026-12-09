import type { BlockRegistry } from "../../rendering/shared";
import { navigationBlocks } from "./blocks";

export { indexListBlock } from "./blocks";

export class NavigationBlocksModule {
  private constructor() {}

  /** Registra sus bloques en `blocks`: solo existen en la aplicación que compone este módulo. */
  static create(blocks: BlockRegistry): NavigationBlocksModule {
    blocks.register(navigationBlocks);
    return new NavigationBlocksModule();
  }
}
