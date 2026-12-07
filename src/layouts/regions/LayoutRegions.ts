/**
 * Huecos con nombre que el layout reserva para piezas de otros módulos. El layout no conoce las piezas:
 * cada módulo registra las suyas al componerse y, si no se compone, su hueco queda vacío.
 *
 * Contrato común a toda pieza:
 * - Recibe un solo prop, `context`: lo que la página sabe de la ruta (hoy, el `DocumentPageContext` de
 *   documents; `undefined` en las demás páginas). El layout lo reenvía sin leerlo.
 * - Si no aplica, no dibuja ningún elemento: el layout detecta una región vacía con
 *   `:has(> :not(script, style))` y entonces la oculta o quita su disparador.
 * - Sus scripts corren una vez con `ClientRouter`: delegación o `astro:page-load`.
 *
 * Contrato de cada región (qué caja da el layout · qué se espera de la pieza):
 * - `header-bottom` (varias) · Franja de ancho completo bajo la cabecera, en línea (`flex`, `gap-3`,
 *   texto `sm`), con el disparador del lateral derecho al final; se oculta si ninguna pieza dibuja. La
 *   pieza es contenido de una línea que puede encogerse (`min-w-0`); su alto suma al de la cabecera fija.
 * - `left-side` / `right-side` (una) · En vistas anchas la pieza es un hijo directo de la fila del
 *   contenido, a un lado del `main`: fija su propio ancho, `sticky` y modos de columna (contraída,
 *   compacta). En las angostas (bajo `md`) el layout la pone en un panel desde su lado
 *   (`min(80vw, 20rem)`, alto completo) con su disparador, cierre, fondo, Escape y cierre al elegir un
 *   enlace; la pieza llena el panel y desplaza su propio contenido, sin panel, fondo ni disparador
 *   propios. El `label` del registro nombra el contenido en el disparador y el cierre.
 * - `footer` (varias) · Bloque centrado (`max-w-4xl`) sobre la línea fija del proyecto, en flujo normal
 *   y apiladas en orden de registro; se oculta si ninguna pieza dibuja.
 * - `background` (una) · Capa fija detrás de todo, del tamaño de la ventana, con `aria-hidden` y sin
 *   eventos de puntero. La pieza es decorativa: se ocupa de llenar la capa y no lleva contenido con
 *   significado ni interacción. Sin pieza, el layout pinta el patrón del tema.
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
