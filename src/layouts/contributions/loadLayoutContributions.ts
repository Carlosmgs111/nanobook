import type { LayoutContributionRegistry } from "./LayoutContributionRegistry";
import { loadLayoutContribution } from "./loadLayoutContribution";

type AstroComponent = (props: Record<string, unknown>) => unknown;

export interface ViewControl {
  readonly label: string;
  readonly Component: AstroComponent;
}
export type PageScript = AstroComponent;

/** Carga los componentes aportados al cromo del layout, listos para dibujar. */
export async function loadLayoutContributions(registry: LayoutContributionRegistry) {
  const viewControls = await Promise.all(
    registry.forSlot("view-control").map(async (definition): Promise<ViewControl> => ({
      label: definition.label ?? definition.name,
      Component: await loadLayoutContribution(definition),
    })),
  );
  const pageScripts: PageScript[] = await Promise.all(registry.forSlot("page-script").map(loadLayoutContribution));
  return { viewControls, pageScripts };
}
