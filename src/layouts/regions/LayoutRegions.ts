/**
 * Huecos con nombre que el layout reserva para piezas de otros módulos. El layout no conoce las piezas:
 * cada módulo registra las suyas al componerse y, si no se compone, su hueco queda vacío.
 *
 * El contrato es la petición: una pieza no recibe props. Lee `Astro.request` y `Astro.params` y decide
 * si se dibuja (por ejemplo, la navegación no se dibuja fuera de un libro).
 *
 * - `header-bottom`: franja de ancho completo bajo la cabecera; se oculta si queda vacía. Admite varias
 *   piezas, en línea.
 * - `left-side` / `right-side`: laterales. Columna en vistas anchas; en las angostas, panel que despliega
 *   el layout desde su lado, con su propio disparador (el izquierdo en la cabecera, el derecho al final de
 *   la franja `header-bottom`). La pieza solo aporta el contenido y llena el panel, por eso admiten una sola.
 * - `footer`: sobre la línea fija del proyecto, al pie de la página; se oculta si queda vacía. Admite varias.
 * - `background`: el fondo, detrás de todo. Una sola pieza, decorativa: el layout la envuelve sin eventos de
 *   puntero ni lectura accesible. Sin pieza, el layout pinta el patrón del tema.
 */
export const LAYOUT_REGION_CARDINALITY = {
  "header-bottom": "many",
  "left-side": "one",
  "right-side": "one",
  footer: "many",
  background: "one",
} as const satisfies Record<string, "one" | "many">;

export type LayoutRegionName = keyof typeof LAYOUT_REGION_CARDINALITY;

export const LAYOUT_REGIONS = Object.keys(LAYOUT_REGION_CARDINALITY) as readonly LayoutRegionName[];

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
