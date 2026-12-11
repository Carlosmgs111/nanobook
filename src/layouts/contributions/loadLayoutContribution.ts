import type { LayoutContributionDefinition } from "./LayoutContributionRegistry";

type AstroComponent = (props: Record<string, unknown>) => unknown;

/**
 * Tabla ruta → módulo de los componentes que un módulo puede aportar al cromo del layout. El registro
 * decide qué aportes existen; esto solo carga el que se pide.
 *
 * El patrón nombra los módulos que aportan, y no `*`, por la misma razón que en `loadLayoutPiece`: un
 * glob mete en el grafo del build todos los componentes que encaja, y con ellos su CSS. Un módulo nuevo
 * que aporte al layout debe añadirse aquí.
 */
const contributionLoaders = import.meta.glob<{ default: AstroComponent }>("/src/theme/browser/ui/components/*.astro");

export async function loadLayoutContribution(definition: LayoutContributionDefinition): Promise<AstroComponent> {
  const load = contributionLoaders[definition.component];
  if (!load) {
    throw new Error(
      `El aporte "${definition.name}" no existe o su módulo no está en el glob de loadLayoutContribution.ts: ${definition.component}`,
    );
  }
  return (await load()).default;
}
