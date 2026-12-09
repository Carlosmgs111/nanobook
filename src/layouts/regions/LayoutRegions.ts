import { LAYOUT_REGION_CARDINALITY, LAYOUT_REGIONS, type LayoutRegionName } from "../pieces/regions";

export { LAYOUT_REGION_CARDINALITY, LAYOUT_REGIONS, type LayoutRegionName } from "../pieces/regions";

export interface LayoutPiece {
  region: LayoutRegionName;
  /** Ruta del componente desde la raíz del proyecto, con la forma `/src/<módulo>/browser/components/<Pieza>/<Pieza>.astro`. */
  component: string;
  /** Nombre del contenido, para el disparador y el cierre del panel en vista angosta (p. ej. «Navegación»). */
  label?: string;
}

export interface LayoutRegions {
  register(pieces: readonly LayoutPiece[]): void;
  /** Componentes de la región, en orden de registro. */
  componentsFor(region: LayoutRegionName): readonly string[];
  /** Nombre del contenido de la región: el de la primera pieza que lo da. */
  labelFor(region: LayoutRegionName): string | undefined;
}

const COMPONENT_PATH = /^\/src\/[^/]+\/browser\/components\/[^/]+\/[^/]+\.astro$/;

export function createLayoutRegions(): LayoutRegions {
  const regions = new Map<LayoutRegionName, LayoutPiece[]>();
  return {
    register(pieces) {
      for (const piece of pieces) {
        const { region, component } = piece;
        if (!LAYOUT_REGIONS.includes(region)) throw new Error(`Región de layout desconocida "${region}"`);
        if (!COMPONENT_PATH.test(component)) {
          throw new Error(`La pieza de layout debe vivir en /src/<módulo>/browser/components/<Pieza>/: ${component}`);
        }
        const registered = regions.get(region) ?? [];
        if (registered.some((other) => other.component === component)) {
          throw new Error(`Pieza duplicada en "${region}": ${component}`);
        }
        if (LAYOUT_REGION_CARDINALITY[region] === "one" && registered.length > 0) {
          throw new Error(
            `La región "${region}" admite una sola pieza y ya la ocupa ${registered[0].component}: ${component}`,
          );
        }
        regions.set(region, [...registered, piece]);
      }
    },
    componentsFor(region) {
      return (regions.get(region) ?? []).map((piece) => piece.component);
    },
    labelFor(region) {
      return (regions.get(region) ?? []).find((piece) => piece.label)?.label;
    },
  };
}
