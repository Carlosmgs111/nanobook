import type { LayoutCatalogRegion, LayoutDeclaration } from "../../server";

/** Una pieza en la forma del autor: su nombre, o un mapa `{ nombre: props }`. */
type Entry = LayoutDeclaration[string][number];

const nameOf = (entry: Entry): string =>
  typeof entry === "string" ? entry : (Object.keys(entry)[0] ?? "");

/** Las piezas que ocupan hoy una región, en su orden, tal como las ofrece el catálogo. */
export function selectedPieces(
  layout: LayoutDeclaration | undefined,
  region: LayoutCatalogRegion
): string[] {
  const offered = new Set(region.pieces.map((piece) => piece.name));
  return (layout?.[region.name] ?? []).map(nameOf).filter((name) => offered.has(name));
}

/**
 * Aplica lo que el autor eligió al layout: por cada región del catálogo, las piezas elegidas (conservando
 * los props de las que ya estaban) y, detrás, las que el catálogo no ofrece (piezas con props o ajenas a
 * la edición), que la interfaz no puede mostrar y por tanto no debe borrar. Una región vacía se omite.
 */
export function applyLayoutSelection(
  layout: LayoutDeclaration | undefined,
  catalog: readonly LayoutCatalogRegion[],
  selection: Readonly<Record<string, readonly string[]>>
): LayoutDeclaration {
  const next: LayoutDeclaration = { ...layout };
  for (const region of catalog) {
    const existing = layout?.[region.name] ?? [];
    const offered = new Set(region.pieces.map((piece) => piece.name));
    const chosen = (selection[region.name] ?? []).filter((name) => offered.has(name));
    const kept = existing.filter((entry) => !offered.has(nameOf(entry)));
    const entries: Entry[] = [
      ...chosen.map((name) => existing.find((entry) => nameOf(entry) === name) ?? name),
      ...kept,
    ];
    if (entries.length > 0) next[region.name] = entries;
    else delete next[region.name];
  }
  return next;
}
