/**
 * Huecos con nombre que el layout reserva para piezas de otros módulos. Cada documento declara qué pieza
 * ocupa cada uno; el registro de piezas dice cuáles existen y dónde pueden ir.
 *
 * Contrato común a toda pieza:
 * - Recibe sus props validados y `context`: lo que la página sabe de la ruta (hoy, el `DocumentPageContext` de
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
 * - `overlay` (varias) · Capa fija sobre todo el contenido (`inset: 0`, `z-index: 80`: sobre cabecera,
 *   laterales y menús; bajo los toasts); se oculta si ninguna pieza dibuja. El layout envuelve cada pieza en
 *   su despliegue (`[data-overlay="<nombre>"]`, cerrado e `inert` desde el servidor, con fondo): lo abre y
 *   cierra cualquier botón con `data-overlay-trigger="<nombre>"` (o `window.nanobookOverlay.open/close`), y
 *   él se ocupa del fondo, Escape, el foco (entra al `[data-overlay-autofocus]` o al primer elemento,
 *   queda atrapado y vuelve al disparador) y la animación sobre `[data-open]`; avisa con los eventos
 *   `overlay:open` y `overlay:close`. La pieza aporta su `role` (`dialog` con `aria-modal`, `status`…) y su
 *   contenido, y un botón de cierre con `data-overlay-close`. Un disparador sin pieza se oculta.
 */
export const LAYOUT_REGION_CARDINALITY = {
  "header-bottom": "many",
  "left-side": "one",
  "right-side": "one",
  footer: "many",
  background: "one",
  overlay: "many",
} as const satisfies Record<string, "one" | "many">;

export type LayoutRegionName = keyof typeof LAYOUT_REGION_CARDINALITY;

export const LAYOUT_REGIONS = Object.keys(LAYOUT_REGION_CARDINALITY) as readonly LayoutRegionName[];

export function isLayoutRegion(value: string): value is LayoutRegionName {
  return Object.hasOwn(LAYOUT_REGION_CARDINALITY, value);
}
