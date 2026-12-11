/**
 * Dónde puede un módulo aportar algo al cromo del layout (lo que rodea al documento y no lo declara el
 * documento: eso son las piezas de región).
 *
 * - `view-control`: un control del menú «Vista» de la cabecera (necesita `label`).
 * - `page-script`: comportamiento de cliente que corre en todas las páginas, con o sin control visible.
 */
export type LayoutContributionSlot = "view-control" | "page-script";

export interface LayoutContributionDefinition {
  readonly name: string;
  readonly slot: LayoutContributionSlot;
  /** `/src/<módulo>/browser/ui/components/<Componente>.astro`. Texto, no un import: el registro no arrastra componentes. */
  readonly component: string;
  /** Rótulo junto al control; obligatorio en `view-control`. */
  readonly label?: string;
}

export interface LayoutContributionRegistry {
  forSlot(slot: LayoutContributionSlot): readonly LayoutContributionDefinition[];
  /** Registra aportes; si uno no es válido o se repite, nombra el aporte y no registra ninguno. */
  register(definitions: readonly LayoutContributionDefinition[]): void;
}

const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;
const COMPONENT_PATH = /^\/src\/[^/]+\/browser\/ui\/components\/[^/]+\.astro$/;
const SLOTS: readonly LayoutContributionSlot[] = ["view-control", "page-script"];

export function createLayoutContributionRegistry(): LayoutContributionRegistry {
  const byName = new Map<string, LayoutContributionDefinition>();

  return {
    forSlot: (slot) => [...byName.values()].filter((definition) => definition.slot === slot),
    register(definitions) {
      const next = new Map(byName);
      for (const definition of definitions) {
        const { name, slot, component, label } = definition;
        if (!NAME_PATTERN.test(name)) throw new Error(`Nombre de aporte inválido "${name}": debe cumplir ${NAME_PATTERN}`);
        if (!SLOTS.includes(slot)) throw new Error(`Espacio de layout desconocido "${slot}" en el aporte "${name}"`);
        if (!COMPONENT_PATH.test(component)) {
          throw new Error(`El aporte "${name}" debe vivir en /src/<módulo>/browser/ui/components/: ${component}`);
        }
        if (slot === "view-control" && !label) throw new Error(`El aporte "${name}" (view-control) necesita un label`);
        if (next.has(name)) throw new Error(`Aporte duplicado "${name}"`);
        next.set(name, definition);
      }
      byName.clear();
      for (const [name, definition] of next) byName.set(name, definition);
    },
  };
}
