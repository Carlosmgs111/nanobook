import type { Heading } from "../../server";

/**
 * Entrega por petición, dentro de documents, de los títulos del documento que se está mostrando: la
 * página los calcula al renderizar y los publica; la tabla de contenidos (una pieza del layout, que no
 * recibe props) los lee con la misma petición. En Astro el frontmatter de la página termina antes de que
 * se dibuje el layout, así que la lectura siempre llega después de la publicación.
 *
 * Sin publicación (otras páginas, o un documento protegido sin desbloquear) no hay títulos.
 */
const outlines = new WeakMap<Request, readonly Heading[]>();

export function provideDocumentOutline(request: Request, headings: readonly Heading[]): void {
  outlines.set(request, headings);
}

export function documentOutline(request: Request): readonly Heading[] {
  return outlines.get(request) ?? [];
}
