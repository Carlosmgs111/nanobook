# Layout declarado por el documento

**Fecha:** 2026-12-09 · **Estado:** aprobado para planificar · **Módulos:** `documents`, `layouts`, `navigation`, `application`

## Problema

Hoy ningún documento decide qué regiones del layout muestra. `Application` registra piezas por región para toda la aplicación (`createLayoutRegions`) y cada pieza deduce del `context` de la página si se dibuja:

- `SidebarNav` y `Breadcrumb` se dibujan si hay contexto y quien mira puede leer el libro.
- `TableOfContents` se dibuja si `headings` no está vacío. Las páginas de edición, creación y vista previa pasan `headings: []` como interruptor implícito.

No hay forma de que un documento pida otra composición, ubique una pieza en otra región o le pase opciones.

## Objetivo

Que cada documento declare en su frontmatter qué pieza ocupa cada región, con sus props, y que esa declaración se valide y se interprete para cargar los componentes bajo demanda, con el mismo mecanismo que usa `rendering` para los bloques: nombre, ruta del componente como texto, esquema zod y carga diferida con `import.meta.glob`.

## Decisiones

| Tema | Decisión |
|---|---|
| Qué declara el autor | Región → pieza (con props opcionales). |
| Documento sin `layout` | Sin herencia: una región que no aparece está vacía. La página se construye solo con el frontmatter de su documento. |
| Documentos nuevos | Copian una sola vez el `layout` de su índice padre o, si el padre no tiene, el valor por defecto inyectado por `Application`. Queda como dato visible y editable. |
| Documentos existentes | Un script único escribe el layout que se ve hoy (migas, navegación y TOC). |
| Cambios a varios documentos | Explícitos, documento por documento. Sin presets por nanobook. Una herramienta para un subárbol puede venir después. |
| Edición, creación y vista previa | Usan el layout del documento; cada pieza decide si aplica (p. ej. `toc` sin títulos no se dibuja). |
| Reparto | `documents` declara e interpreta el dato; `layouts` registra las piezas, valida y dibuja. Ninguna página nombra piezas ni usa slots: las piezas siguen siendo módulos compuestos y opcionales. |

Se descartaron: extender `rendering` con piezas de layout (mezcla Markdown con composición de página) y mantener el registro por región filtrado por nombre (sin props ni ubicación por documento).

## Diseño

### 1. Dominio en `documents`: `DocumentLayout`

Forma en el frontmatter:

```yaml
layout:
  header-bottom: [breadcrumb]   # región de varias piezas: lista
  left-side: navigation         # región de una pieza: un nombre…
  right-side:
    toc: { depth: 3 }           # …o un nombre con sus props
```

- Una referencia es un nombre (`navigation`) o un mapa de una entrada (`{ toc: { depth: 3 } }`). Las listas admiten ambas formas mezcladas.
- `documents/server/domain/layout/`:
  - `LayoutPieceRef { name: string; props: Record<string, unknown> }`: props sin interpretar, como el contenido de una fence.
  - `DocumentLayout`: región (texto) → lista ordenada de `LayoutPieceRef`. Una región ausente está vacía.
  - `DocumentLayout.parse(value: unknown): Result<InvalidDocumentLayoutError, DocumentLayout>` valida solo la forma (claves de texto, referencias bien formadas). No conoce regiones ni piezas: eso lo valida `layouts`.
  - `layout.placements(): readonly { region: string; name: string; props: Record<string, unknown> }[]`, en orden de región y de declaración.
- `Document`:
  - `DocumentMetadata.layout?: DocumentLayout`. `toDocumentMetadata` hoy arma los campos uno por uno: hay que incluirlo ahí.
  - `getLayout(): DocumentLayout` (vacío si no hay).
  - `redacted()` conserva `layout`: es estructura, como `position` o `nanobook`. Un documento protegido sigue mostrando la navegación del libro.
- Al escribir, un `layout` mal formado se rechaza. Al leer un documento ya guardado con un `layout` roto, se ignora con un aviso y la página no falla.

### 2. Lectura y creación

- **Lectura:** la página pasa `document.getLayout().placements()` a `Layout`. No hay caso de uso ni consultas a otros documentos.
- **Creación:** `CreateDocument` lee el índice padre y copia su `layout` al frontmatter del documento nuevo; si el padre no tiene, copia `defaultLayout`. El bloque se escribe en el YAML generado desde `NEW_DOCUMENT_TEMPLATE` y se vuelve a leer con `DocumentLayout.parse` para que dato guardado y leído no diverjan.
- **Valor por defecto:** lo inyecta `Application` en `DocumentModule.create(…, { defaultLayout })`. Nombra piezas de `navigation`, por eso vive en la raíz de composición y no en `documents`. Si `navigation` no se compone, `Application` no las incluye. Solo se usa al crear documentos y en la migración.

### 3. `layouts`: registro de piezas, validación y dibujo

Registro (reemplaza a `createLayoutRegions` / `LayoutPiece`):

```ts
interface LayoutPieceDefinition {
  name: string;                         // "breadcrumb", "navigation", "toc"
  component: string;                    // /src/<módulo>/browser/components/<P>/<P>.astro
  regions: readonly LayoutRegionName[]; // dónde puede ir
  props: ZodType<unknown>;              // valida lo que escribe el autor
  label?: string;                       // disparador y cierre del panel lateral
}

interface LayoutPieceRegistry {
  register(definitions: readonly LayoutPieceDefinition[]): void;
  find(name: string): LayoutPieceDefinition | undefined;
  readonly pieces: readonly LayoutPieceDefinition[];
}
```

- `createLayoutPieceRegistry()` falla al componer, nombrando la pieza, si un nombre es inválido o está repetido, si la ruta no cumple el patrón o si una región no existe. Si falla, no registra ninguna (como `createBlockRegistry`).
- Se conservan `LAYOUT_REGION_CARDINALITY` y el contrato de cada región.
- Registros iniciales:
  - `navigation`: `breadcrumb` → `header-bottom`; `navigation` → `left-side`, `right-side` (label «Navegación»).
  - `documents`: `toc` → `left-side`, `right-side` (label «En esta página»).

Validación, función pura:

```ts
validateLayout(registry, placements) => {
  pieces: readonly PlacedLayoutPiece[]; // { region, name, component, props, label? }
  issues: readonly LayoutIssue[];       // { region, name, kind, message }
}
```

Problemas (`kind`): `unknown-piece`, `region-not-allowed`, `unknown-region`, `cardinality-exceeded` (se queda la primera), `invalid-props`.

- **Al escribir:** `documents` la recibe como puerto `LayoutValidator` (inyectado por `Application`) y rechaza en `CreateDocument`, `UpdateDocument` y por tanto en el editor y en `create_document` / `update_document`, con el mismo formato que `validateMarkdownBlocks`.
- **Al leer:** la llama `Layout` con el registro de `getApp()`; los problemas se avisan en consola y esas piezas se saltan.

Dibujo:

- `<Layout layout={placements} context={context}>`. Sin `layout` (páginas fuera de `documents`) no se dibujan regiones.
- `LayoutRegion` toma las piezas validadas de su región y las carga con `loadLayoutPiece` (`import.meta.glob`). Cada pieza recibe `{ ...props, context }`, como `BlockHost`.
- `SidePanel` y `SidePanelToggle` toman el `label` de la pieza colocada.
- Se mantienen la detección de región vacía con `:has(...)` y el despliegue de los laterales.

### 4. Contexto, agentes, migración

- **Contexto:** se mantiene `DocumentPageContext { nanobookSlug, documentPath, headings }`: dato de la ruta, aparte de los props. Las vistas sin contenido siguen pasando `headings: []`; ahora es dato, no interruptor.
- **Agentes:** la guía `documents` explica la clave `layout`; una guía `layout` generada desde el registro lista cada pieza con sus regiones y el esquema de sus props. Los errores de validación llegan como `AgentToolError` con región y pieza.
- **Migración:** script único en `scripts/`, idempotente, que escribe el layout por defecto en los documentos sin `layout` mediante el repositorio (revisión optimista) y emite `DocumentUpdated` para invalidar las cachés de páginas y de navegación. Se ejecuta antes de desplegar la lectura nueva.

## Pruebas

- `documents`: `DocumentLayout.parse` (ambas formas, rechazos), `placements()` en orden, `redacted()` conserva `layout`, `CreateDocument` copia del padre o del valor por defecto, `UpdateDocument` y `CreateDocument` rechazan un layout inválido.
- `layouts`: `createLayoutPieceRegistry` (duplicados, rutas, regiones, atomicidad) y `validateLayout` (cada `kind`, cardinalidad).
- Migración: idempotencia.
- Dibujo: verificación manual en el navegador (sin pruebas que repitan el marcado del layout).

## Orden de entrega

1. Dominio y parse en `documents`.
2. Registro y validación en `layouts`.
3. Piezas registradas por nombre en `navigation` y `documents`.
4. `Layout` dibuja desde `layout`.
5. Validación al escribir y copia al crear.
6. Migración.
7. Retirar `createLayoutRegions` y el registro por región; actualizar los README de `layouts`, `documents` y `navigation`.

## Fuera de alcance

- Herencia o cascada desde índices y presets por nanobook.
- Herramienta para aplicar un layout a un subárbol.
- Layout declarado por páginas fuera de `documents`.
