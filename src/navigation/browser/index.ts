import type { LayoutRegions } from "../../layouts/regions";
import type { BlockRegistry } from "../../rendering/shared";
import { navigationBlocks } from "./blocks";
import { navigationLayoutPieces } from "./layoutPieces";

export { indexListBlock } from "./blocks";
export { navigationLayoutPieces } from "./layoutPieces";

export class NavigationBlocksModule {
  private constructor() {}

  /** Registra sus bloques en `blocks`: solo existen en la aplicación que compone este módulo. */
  static create(blocks: BlockRegistry): NavigationBlocksModule {
    blocks.register(navigationBlocks);
    return new NavigationBlocksModule();
  }
}

export class NavigationLayoutModule {
  private constructor() {}

  /** Ocupa las regiones del layout (botón de la barra lateral, migas y barra lateral). Sin este módulo quedan vacías. */
  static create(regions: LayoutRegions): NavigationLayoutModule {
    regions.register(navigationLayoutPieces);
    return new NavigationLayoutModule();
  }
}
