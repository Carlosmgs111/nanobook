import type { LayoutPieceRegistry } from "./LayoutPieceRegistry";
import { LAYOUT_REGIONS, LAYOUT_REGION_CARDINALITY, type LayoutRegionName } from "./regions";

/** Cómo se nombra cada región ante el autor. */
const REGION_LABELS: Record<LayoutRegionName, string> = {
  "header-bottom": "Bajo la cabecera",
  "left-side": "Lateral izquierdo",
  "right-side": "Lateral derecho",
  footer: "Pie de página",
  background: "Fondo",
  overlay: "Superposición",
};

/** Misma forma que `LayoutCatalogRegion` de `documents/server/DocumentPageContext.ts`: cada módulo define su tipo para no importarse; si cambia uno, cambia el otro. */
export interface LayoutCatalogPiece {
  name: string;
  label: string;
}

export interface LayoutCatalogRegion {
  name: LayoutRegionName;
  label: string;
  cardinality: "one" | "many";
  pieces: LayoutCatalogPiece[];
}

/**
 * Lo que un autor puede elegir por región: las piezas visibles del registro cuyos props aceptan estar
 * vacíos (aún no se editan props desde la interfaz). Las regiones sin piezas que ofrecer no aparecen.
 */
export function layoutCatalog(registry: LayoutPieceRegistry): LayoutCatalogRegion[] {
  const catalog: LayoutCatalogRegion[] = [];
  for (const region of LAYOUT_REGIONS) {
    const pieces = registry.pieces
      .filter((piece) => !piece.hidden && piece.regions.includes(region) && piece.props.safeParse({}).success)
      .map((piece) => ({ name: piece.name, label: piece.label ?? piece.name }));
    if (pieces.length > 0) {
      catalog.push({ name: region, label: REGION_LABELS[region], cardinality: LAYOUT_REGION_CARDINALITY[region], pieces });
    }
  }
  return catalog;
}
