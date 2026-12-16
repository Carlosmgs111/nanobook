# Layouts

> Composición visual compartida de Astro: documentos HTML base, cabecera, shell de página y scripts de restauración de estado.

**Nivel:** Núcleo (adaptador de Astro)  ·  **Entornos:** browser (componentes Astro SSR con scripts cliente)

## Qué hace
- `Layout.astro`: documento completo para páginas autenticadas y de lectura. Obtiene la sesión (o usa la que recibe vía prop `session`), pide el tema de la página a `themeModule.resolvePageTheme` (con la cookie `nanobook-color-mode`), y escribe `<html data-theme data-theme-key data-color-mode>`, `<style data-nanobook-theme>` y `<meta data-theme-state>`; activa `ClientRouter`.
- `LandingLayout.astro`: documento para la landing pública; mismo mecanismo de tema, sin shell. Usa el tema `default`.
- Del tema, ambos documentos solo usan lo que `theme` les da: el caso de uso `themeModule.resolvePageTheme` (resuelve y compila el tema y lee el modo de color de la cookie), y los componentes `ThemeHead` (variables en `<style data-nanobook-theme>` y estado en `<meta data-theme-state>`) y `LayerOrder` (orden de capas `nb-*`, primer elemento del `<head>`), que viven en `theme/browser/ui`. `layouts` ya no tiene código de tema propio.
- `components/LayoutShell.astro`: estructura de la página (cabecera, `SidePanel` izquierdo, `main` con prosa, `SidePanel` derecho, footer, `ToastHost`, controladores de cierre de sesión y estado de autenticación) y coordina el ancho de contenido entre `#content-wrapper` y `#header-inner`.
- `components/Header.astro`: marca, navegación del proyecto (Explorar, Mis nanobooks, Temas), menú «Vista» (los controles aportados por módulos, como el modo de color, y el ancho), menú de cuenta/«Ingresar», migas del nanobook, y cierre de menús con Escape/clic fuera. Los enlaces dependientes de sesión llevan `data-auth-required` / `data-auth-anonymous`.
- `components/ContentWidthToggle.astro`: botón de ancho constreñido/completo; guarda la elección en la cookie `nanobook-content-width` y llega ya en su estado.
- `contentWidth.ts`: nombre de la cookie del ancho y `normalizeContentWidth`. `Layout` la lee y escribe `data-content-mode` en `#content-wrapper`, `#header-inner` y el botón desde el servidor, sin script de restauración ni salto al cargar.
- `contributions/`: lo que un módulo aporta al cromo del layout sin que el layout lo importe. `LayoutContributionRegistry` admite dos espacios, `view-control` (un control con rótulo en el menú «Vista» de `Header`) y `page-script` (comportamiento de cliente que corre en toda página, también en `LandingLayout`). Cada módulo registra los suyos en `Application` (`theme` aporta el modo de color y `ThemeNavigationController`); `loadLayoutContribution` los carga con un glob que nombra los módulos que aportan, como `loadLayoutPiece`.
- `components/Footer.astro`: encima, la región `footer` (lo que aporten los módulos; se oculta vacía); debajo, la línea fija del proyecto (marca y lema).
- `components/Overlay.astro`: la región `overlay`, una capa fija sobre todo el contenido (`inset: 0`, `z-index: 80`; se oculta vacía). Envuelve cada pieza en su despliegue `[data-overlay="<nombre>"]` (cerrado e `inert` desde el servidor, con fondo) y es dueño del comportamiento: abre y cierra cualquier botón con `data-overlay-trigger="<nombre>"` (o `window.nanobookOverlay`), y se ocupa del fondo, Escape, el foco y la animación sobre `[data-open]`; emite `overlay:open`/`overlay:close` y oculta los disparadores sin pieza.
- `components/Background.astro`: el fondo fijo detrás de todo. Pinta el patrón del tema (`.grid-overlay`) salvo que una pieza ocupe la región `background`; la envuelve con `aria-hidden` y sin eventos de puntero.
- `components/LayoutRegion.astro` y `pieces/`: el documento declara qué pieza ocupa cada región. `pieces/` tiene el registro de piezas con nombre (`createLayoutPieceRegistry`; cada módulo registra `{ name, component, regions, props, label? }` al componer `Application`), `validateLayout` (valida las colocaciones contra el registro: pieza desconocida, región no admitida, props inválidas, cardinalidad), `createPageRegions`/`PageRegions` (las piezas válidas de una página, por región, con su `context`), `layoutPiecesGuide` (la guía `layout` para agentes, generada desde el registro) y `loadLayoutPiece` (carga diferida del componente con `import.meta.glob`, ruta `/src/<módulo>/browser/components/<Pieza>/<Pieza>.astro`). `Layout` valida una vez y `LayoutRegion` dibuja las piezas de su región con sus props y el `context` de la página. `header-bottom`, `footer` y `overlay` admiten varias piezas; `left-side`, `right-side` y `background`, una sola (`LAYOUT_REGION_CARDINALITY`). Una colocación inválida se omite con un aviso en el log; una región sin piezas no dibuja nada (la franja de migas se oculta con `:has`). El contrato de cada región está en «Contrato de las regiones».
- `components/SidePanel.astro` (`side: "left" | "right"`) y `components/SidePanelToggle.astro`: cada lateral es columna en vistas anchas y panel desplegable desde su lado bajo 768px. El despliegue es del layout: el disparador (solo si alguna pieza ocupa la región, con `body:has(#<side>-side > …)`; el izquierdo es un ícono junto a la marca, el derecho lleva el `label` de la región al final de la franja de migas), el botón de cierre junto al borde del panel, el fondo, Escape y cerrar al elegir un enlace del panel; el estado vive en `[data-side-panel][data-open]`. La pieza solo aporta el contenido y llena el panel; los modos propios de la columna (contraída, compacta) siguen siendo de la pieza.
- NO contiene reglas de negocio, resolución de temas (la hace `theme`), autenticación (la hace `auth`) ni datos de navegación (los obtiene `navigation`).

## Cómo está construido
```text
src/layouts/
  Layout.astro
  LandingLayout.astro
  components/
    LayoutShell.astro
    Header.astro
    Footer.astro
    Background.astro
    Overlay.astro
    ContentWidthToggle.astro
    LayoutRegion.astro
    SidePanel.astro
    SidePanelToggle.astro
  pieces/
    regions.ts              # LAYOUT_REGIONS, cardinalidad, isLayoutRegion
    LayoutPieceRegistry.ts  # createLayoutPieceRegistry
    validateLayout.ts       # validación de las colocaciones de un documento
    PageRegions.ts          # createPageRegions: piezas y etiqueta por región
    layoutPiecesGuide.ts    # guía `layout` para agentes
    loadLayoutPiece.ts      # import.meta.glob de las piezas
    index.ts
```
- **Capas (domain / application / infraestructure):** No aplica. Es un adaptador de presentación de Astro; la lógica vive en los módulos que consume.
- **Puertos:** No aplica; consume `getApp()` (`Application` del servidor) en el frontmatter SSR.
- **Eventos / DOM:** el shell escucha `content:mode` en `#content-wrapper` y propaga `data-content-mode` a `#header-inner`; los scripts se re-ejecutan en `astro:after-swap` / `astro:page-load` y usan banderas globales (como `__nanobookThemeNavigation`) para no duplicar listeners con `ClientRouter`.
- **Persistencia:** cookie `nanobook-color-mode` (modo de color) y cookie `nanobook-content-width` (ancho del contenido); no hay base de datos ni servicios externos.
- **Librerías:** `astro` y `astro:transitions` (`ClientRouter`); estilos de `src/shared/styles/global.css` (importa `theme/browser/ui/styles/contract.css`) y Tailwind.

## Cómo se usa
- Página típica (el `theme` es la referencia del tema, `ThemeReference`, p. ej. la del nanobook; el layout la resuelve y la instala):
```astro
<Layout title="Temas" description="..." session={session} theme={nanobook.getSettings().theme}
        >
  ...
</Layout>
```
Props de `Layout`: `title`, `description`, `loginHref` (`/login`), `canonicalHref`, `theme`, `session` (si se pasa, incluso `null`, no se consulta la sesión), `layout` (las colocaciones que declara el documento, `document.getLayout().placements()`; sin `layout` no hay regiones) y `context` (lo que la página sabe de la ruta; el layout no lo lee y lo reenvía a cada pieza de las regiones). Las páginas de documents pasan su `layout` y su `DocumentPageContext` (`{ nanobookSlug, documentPath, headings }`); las demás no pasan nada y no dibujan regiones. Las páginas no importan ni nombran piezas: solo pasan las colocaciones del documento.

### Contrato de las regiones
Común a toda pieza: recibe sus props validados y `context` (hoy el `DocumentPageContext` de documents o `undefined`); si no aplica, no dibuja ningún elemento (el layout detecta la región vacía con `:has(> :not(script, style))` y la oculta o quita su disparador); sus scripts corren una vez con `ClientRouter` (delegación o `astro:page-load`).

| Región | Piezas | Qué da el layout | Qué se espera de la pieza |
|---|---|---|---|
| `header-bottom` | varias | Franja de ancho completo bajo la cabecera, en línea (`flex`, `gap-3`, texto `sm`), con el disparador del lateral derecho al final; oculta si ninguna pieza dibuja. | Contenido de una línea que puede encogerse (`min-w-0`); su alto suma al de la cabecera fija. |
| `left-side` / `right-side` | una | Ancha: la pieza es hijo directo de la fila del contenido, a un lado del `main`. Angosta (bajo `md`): panel desde su lado (`min(80vw, 20rem)`, alto completo) con disparador, cierre, fondo, Escape y cierre al elegir un enlace. | Ancha: fija su ancho, `sticky` y sus modos de columna. Angosta: llena el panel y desplaza su contenido, sin panel, fondo ni disparador propios. El `label` de la pieza nombra el contenido. Los flotantes que abra (lista compacta, etiquetas) se abren hacia el interior de la página: el lado lo da `[data-side-panel="left"|"right"]` en un ancestro, que el layout garantiza (`SidePanel.astro.test.ts`). |
| `footer` | varias | Bloque centrado (`max-w-4xl`) sobre la línea fija del proyecto, en flujo normal y en orden de registro; oculto si ninguna pieza dibuja. | Contenido de bloque. |
| `overlay` | varias | Capa fija sobre todo el contenido (`z-index: 80`); oculta si ninguna pieza dibuja. Envuelve cada pieza en su despliegue cerrado, con fondo, y se ocupa de abrirlo (`data-overlay-trigger`), Escape, foco atrapado y animación. | Su `role` (`dialog` con `aria-modal`, `status`…) y su contenido; un botón de cierre con `data-overlay-close` y, si quiere, `data-overlay-autofocus` en el elemento que recibe el foco. Con significado, a diferencia de `background`. |
| `background` | una | Capa fija del tamaño de la ventana detrás de todo, `aria-hidden` y sin eventos de puntero. Sin pieza, el patrón del tema. | Decorativa: llena la capa; sin contenido con significado ni interacción. |
- **Escala de apilado (`z-index`):** contenido 10 · riel de controles del documento 20 · laterales de página 40 · cabecera y panel lateral 50-61 (fondo 60, panel 61) · menús de la cabecera 70 · `overlay` 80 · toasts 100. Una capa nueva debe encajar aquí.
- El control de ancho del contenido (`ContentWidthToggle`) es del layout y se muestra en todas las páginas.
- Usan `Layout`: `documents/browser/ui/pages/{DocumentPage,EditPage,NewPage,PreviewPage}.astro`, `auth/browser/ui/AuthForm.astro`, `nanobooks/browser/ui/NanobooksPage.astro`, `profiles/browser/ui/ProfilePage.astro` y `pages/verify-email.astro`. Usa `LandingLayout`: `application/browser/ui/LandingPage.astro`.
- Rutas HTTP: ninguna propia.

## Dependencias
- **Depende de:** `application/server` (`getApp`: sesión y tema), `theme` (`normalizeColorModePreference`, `AppliedTheme`; no importa su código de navegador), `auth` (`AuthenticatedUser`), `profiles` (`SignOutController`), `toast` (`ToastHost`), `shared` (estilos, iconos).
- **Lo usan:** las páginas y componentes de presentación listados arriba.
- Acoplamientos a vigilar: depende de muchos módulos a la vez (por naturaleza de composición) y varios de ellos importan `Layout` de vuelta; mantener la lógica fuera del shell y los `<script>` cliente sin importar valores de servidor.

## Seguridad y autorización
- No autoriza: solo muestra u oculta enlaces según `signedIn` (`hidden`, `data-auth-required`, `data-auth-anonymous`); la autorización real ocurre en las rutas y casos de uso. El estado de sesión siempre llega resuelto desde el servidor.
- El JSON de variables del tema se serializa en `data-theme-variables` desde `CompileTheme`, no desde entrada del usuario sin validar (los tokens se validan en `theme`).

## Pruebas
`npx vitest run src/layouts` (`pieces/*.test.ts`: registro, validación de colocaciones, regiones de una página, guía y piezas registradas). La cabecera, los laterales y las regiones vacías se verifican a mano en el navegador; no hay pruebas que lean el código fuente del layout. `themeStyles.test.ts` de `theme` impide `@variant` en los estilos de los componentes (Astro no da ámbito dentro y descarta las reglas con `:global`).

## Decisiones y límites conocidos
- La declaración del layout de un documento vive hoy en documents; la dirección prevista para que pase a layouts está en «Decisiones y límites conocidos» de `src/documents/README.md`.
- Pendientes: la documentación del layout existe duplicada en `layout/` e `interfaz/layout/` con contenido distinto.
