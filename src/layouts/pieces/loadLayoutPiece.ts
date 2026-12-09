type AstroComponent = (props: Record<string, unknown>) => unknown;

/**
 * Tabla ruta → módulo de las piezas que pueden ocupar una región. El registro decide qué piezas
 * existen; esto solo carga la que se pide, al primer uso.
 */
const layoutPieceLoaders = import.meta.glob<{ default: AstroComponent }>("/src/*/browser/components/*/*.astro");

export async function loadLayoutPiece(component: string): Promise<AstroComponent> {
  const load = layoutPieceLoaders[component];
  if (!load) throw new Error(`La pieza de layout registrada no existe: ${component}`);
  return (await load()).default;
}
