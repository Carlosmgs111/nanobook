import type { ZodType } from "zod";
import { isLayoutRegion, type LayoutRegionName } from "./regions";

/**
 * Una pieza que un módulo compuesto ofrece para las regiones del layout. Como un bloque de `rendering`:
 * el documento la nombra, el registro dice dónde puede ir y valida sus props, y el layout la carga al
 * usarla. La ruta es texto (no un import) para que el registro no arrastre componentes.
 */
export interface LayoutPieceDefinition {
  readonly name: string;
  /** `/src/<módulo>/browser/components/<Pieza>/<Pieza>.astro`. */
  readonly component: string;
  /** Regiones donde el autor puede ubicarla. */
  readonly regions: readonly LayoutRegionName[];
  /** Valida los props que escribe el autor. */
  readonly props: ZodType<unknown>;
  /** Nombre del contenido, para el disparador y el cierre del panel lateral (p. ej. «Navegación»). */
  readonly label?: string;
  /** La pone la página (p. ej. un diálogo de la edición), no el autor: no se ofrece al elegir piezas ni se anuncia a los agentes. */
  readonly hidden?: boolean;
}

export interface LayoutPieceRegistry {
  readonly pieces: readonly LayoutPieceDefinition[];
  find(name: string): LayoutPieceDefinition | undefined;
  /**
   * Registra piezas. Cada módulo registra las suyas al componerse. Falla, nombrando la pieza, si el nombre
   * no es válido o se repite, si la ruta no tiene la forma esperada o si una región no existe; en ese
   * caso no registra ninguna.
   */
  register(definitions: readonly LayoutPieceDefinition[]): void;
}

const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;
const COMPONENT_PATH = /^\/src\/[^/]+\/browser\/components\/[^/]+\/[^/]+\.astro$/;

export function createLayoutPieceRegistry(): LayoutPieceRegistry {
  const byName = new Map<string, LayoutPieceDefinition>();

  return {
    get pieces() {
      return [...byName.values()];
    },
    find: (name) => byName.get(name),
    register(definitions) {
      const next = new Map(byName);
      for (const definition of definitions) {
        const { name, component, regions } = definition;
        if (!NAME_PATTERN.test(name)) throw new Error(`Nombre de pieza inválido "${name}": debe cumplir ${NAME_PATTERN}`);
        if (!COMPONENT_PATH.test(component)) {
          throw new Error(`La pieza "${name}" debe vivir en /src/<módulo>/browser/components/<Pieza>/: ${component}`);
        }
        if (regions.length === 0) throw new Error(`La pieza "${name}" debe admitir al menos una región`);
        const unknown = regions.find((region) => !isLayoutRegion(region));
        if (unknown) throw new Error(`Región de layout desconocida "${unknown}" en la pieza "${name}"`);
        // `context` lo inyecta el layout al dibujar la pieza: un autor no puede escribirlo.
        if ((definition.props as { shape?: Record<string, unknown> }).shape?.context !== undefined) {
          throw new Error(`La pieza "${name}" no puede declarar el prop reservado "context"`);
        }
        if (next.has(name)) throw new Error(`Pieza duplicada "${name}"`);
        next.set(name, definition);
      }
      byName.clear();
      for (const [name, definition] of next) byName.set(name, definition);
    },
  };
}
