# Layout declarado por el documento

**Fecha:** 2026-12-09 · **Estado:** aprobado para planificar · **Módulos:** `documents`, `layouts`, `navigation`, `nanobooks`, `application`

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
| Documento sin `layout` | Sin herencia: una región que no aparece está vacía. La página se construye solo con los metadatos de su documento. |
| Documentos nuevos | Si la entrada trae `layout`, se usa (y se valida). Si no, se copia una sola vez el `layout` del índice padre o, si el padre no tiene, el valor por defecto de la composición. Queda como dato visible y editable. |
| Actualización sin `layout` | La entrada que no trae `layout` conserva el guardado; para vaciarlo se escribe `layout: {}`. Evita que un `update_document` que omite el campo borre las regiones. |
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
    toc: {}                     # …o un nombre con sus props (hoy ninguna pieza define props)
```

- Una referencia es un nombre (`navigation`) o un mapa de una entrada (`{ toc: {} }`). Las listas admiten ambas formas mezcladas.
- `documents/server/domain/layout/`:
  - `LayoutDeclaration` (dato plano, apto para JSON y `structuredClone`), en la forma del autor y siempre con listas: `Record<string, (string | Record<string, Record<string, unknown>>)[]>`. Así el mismo dato viaja sin traducción entre el YAML del editor, la API y `metadataJson`. Una región ausente está vacía.
  - `DocumentLayout` (objeto de valor sobre la declaración):
    - `DocumentLayout.parse(value: unknown): Result<InvalidDocumentLayoutError, DocumentLayout>` valida solo la forma (claves de texto, referencias bien formadas) y normaliza las dos formas de referencia. No conoce regiones ni piezas: eso lo valida `layouts`.
    - `toDeclaration(): LayoutDeclaration`.
    - `placements(): readonly { region: string; name: string; props: Record<string, unknown> }[]`, en orden de región y de declaración.
- `Document`:
  - `DocumentMetadata.layout?: LayoutDeclaration`: dato plano, no la instancia, porque `getMetadata()` usa `structuredClone` y los metadatos viajan como JSON a `SerializedEntry` y a las cachés.
  - `getLayout(): DocumentLayout` construye el objeto de valor (vacío si no hay declaración).
  - `toDocumentMetadata` incluye `layout`.
  - `redacted()` conserva `layout`: es estructura, como `position` o `nanobook`. Un documento protegido sigue mostrando la navegación del libro.
- **Estricto al escribir, tolerante al leer.** Los casos de uso parsean con `DocumentLayout.parse` y fallan si no es válido. El repositorio (`DrizzleContentRepository.mapRow`) parsea de forma tolerante: si la declaración guardada está rota, la descarta con un aviso y el documento se carga sin `layout`.

### 2. Persistencia

Hoy los metadatos se leen de `metadataJson` y no del frontmatter, y el frontmatter crudo se regenera desde la plantilla. Para que `layout` sobreviva:

- `serializeMetadata` (`domain/hash.ts`) incluye `layout`.
- `DrizzleContentRepository.mapRow` lee `layout` de `metadataJson` (tolerante, ver arriba).
- `NEW_DOCUMENT_TEMPLATE` y `interpolateTemplate` escriben el bloque `layout` en YAML a partir de los metadatos. Así lo conserva toda regeneración del frontmatter: `UpdateDocument`, `moveTo` y `withSecured`.
- El hash de contenido (`computeContentHash`) no cambia: indexa la caché del cuerpo Markdown, y el layout se dibuja en cada petición, no sale de esa caché.
- La caché de fuentes de documento (`VercelDocumentSourceCache`) sube su namespace de `document:v2` a `document:v3`: las fuentes cacheadas antes del cambio no traen `layout`.

### 3. Escritura y creación

La declaración viaja por todo el camino de escritura:

- `DocumentInput`, `CreateDocumentRequest`, `UpdateDocumentRequest` y `toDocumentInput` ganan `layout?: unknown`.
- El esquema zod `documentInput` de `registerDocumentAgentTools` gana `layout` (objeto opcional).
- El editor: `YamlDocumentContentParser` extrae `layout` del YAML y `HttpDocumentWriter` lo envía.

Casos de uso:

- **`UpdateDocument`:** si la entrada trae `layout`, lo parsea, lo valida con el puerto `LayoutValidator` y lo guarda; si no lo trae, conserva `existingMetadata.layout`.
- **`CreateDocument`:** si la entrada trae `layout`, lo parsea y lo valida; si no, copia el `layout` del índice padre o, si el padre no tiene, `defaultLayout`.
- **Error:** un `layout` mal formado o inválido falla con `InvalidDocumentLayoutError`, nuevo en `DocumentServiceError`. Lleva la lista de problemas con región, pieza y mensaje. Se mapea a 422 en `handleServiceError` y a `AgentToolError` en `documentToolErrors.ts`.

**Composición.** `DocumentModule` se crea dentro de `NanobookModule.create`. Por eso:

- `Application` crea el registro de piezas antes que `NanobookModule`.
- `NanobookModule.create` recibe `{ layoutValidator, defaultLayout }` y se los reenvía a `DocumentModule.create`.
- `defaultLayout` nombra piezas de `navigation`, así que vive en la raíz de composición y no en `documents`. Si `navigation` no se compone, `Application` no las incluye.

### 4. Lectura

La página pasa `document.getLayout().placements()` a `Layout`. No hay caso de uso ni consultas a otros documentos.

### 5. `layouts`: registro de piezas, validación y dibujo

Registro (reemplaza a `createLayoutRegions` / `LayoutPiece` / `LayoutRegions`):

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
- `Application.layoutRegions` pasa a llamarse `Application.layoutPieces`.
- Se conservan `LAYOUT_REGION_CARDINALITY` y el contrato de cada región.
- Registros iniciales; las piezas existentes no definen props (`z.object({}).strict()`):
  - `navigation`: `breadcrumb` → `header-bottom`; `navigation` → `left-side`, `right-side` (label «Navegación»).
  - `documents`: `toc` → `left-side`, `right-side` (label «En esta página»).
- Las definiciones, que llevan esquemas zod, viven en un archivo de servidor de cada módulo. No se exportan desde `navigation/browser/index.ts`, que importa el Worker de la vista previa.

Validación, función pura:

```ts
validateLayout(registry, placements) => {
  pieces: readonly PlacedLayoutPiece[]; // { region, name, component, props, label? }
  issues: readonly LayoutIssue[];       // { region, name, kind, message }
}
```

Problemas (`kind`): `unknown-piece`, `unknown-region`, `region-not-allowed`, `cardinality-exceeded` (se queda la primera), `invalid-props`.

- **Puerto de documents:** `LayoutValidator` es `(placements) => { region, name, message }[]`, con su propio tipo de problema definido en `documents` (el mismo que lleva `InvalidDocumentLayoutError`). `documents` no importa tipos de `layouts`: `Application` adapta la salida de `validateLayout` al puerto.
- **Al leer:** `Layout` llama a `validateLayout` una vez con el registro de `getApp()`. Avisa en consola de cada problema y salta esas piezas.

Dibujo:

- `<Layout layout={placements} context={context}>` valida y pasa `PlacedLayoutPiece[]` por `LayoutShell` a `Header`, `Footer`, `Background`, `SidePanel` y `SidePanelToggle`. Sin `layout` (páginas fuera de `documents`) no se dibujan regiones.
- `LayoutRegion` recibe las piezas de su región y las carga con `loadLayoutPiece` (`import.meta.glob`). Cada pieza recibe `{ ...props, context }`, como `BlockHost`.
- `SidePanel` y `SidePanelToggle` toman el `label` de la pieza colocada, en lugar de pedírselo al registro.
- Se mantienen la detección de región vacía con `:has(...)` y el despliegue de los laterales.

### 6. Contexto, agentes, migración

- **Contexto:** se mantiene `DocumentPageContext { nanobookSlug, documentPath, headings }`: dato de la ruta, aparte de los props. Las vistas sin contenido siguen pasando `headings: []`; ahora es dato, no interruptor.
- **Agentes y editor:** la guía `documents` explica la clave `layout`, incluida la regla de que omitirla conserva la guardada y que para vaciarla se escribe `layout: {}`. En el editor, borrar la clave del YAML tampoco la vacía: `YamlDocumentContentParser` vuelve a mezclar los metadatos base. Una guía `layout`, generada desde el registro, lista cada pieza con sus regiones y el esquema de sus props.
- **Migración:** script único en `scripts/`, idempotente, con el mismo patrón que `scripts/migrate-index-list-block.ts`: escribe directo en la base con `@libsql/client`, actualizando `metadataJson` y el frontmatter guardado, y no emite eventos (el bus es en memoria por proceso y no llegaría al servidor). Importa el mismo `defaultLayout` que usa `Application`, desde un módulo de composición compartido. Se ejecuta antes de desplegar la lectura nueva. Las cachés no necesitan invalidarse a mano: el despliegue reinicia las de memoria y el cambio de namespace a `document:v3` descarta las de Vercel.

## Pruebas

- **`documents`:**
  - `DocumentLayout.parse`: ambas formas y los rechazos;
  - `placements()` en orden;
  - `redacted()` conserva `layout`;
  - `serializeMetadata` y `mapRow` en ida y vuelta, con la lectura tolerante;
  - la regeneración del frontmatter conserva `layout`;
  - `CreateDocument`: precedencia entre entrada, padre y valor por defecto;
  - `UpdateDocument`: conserva sin `layout` y vacía con `{}`;
  - ambos rechazan un layout inválido con `InvalidDocumentLayoutError`;
  - el mapeo HTTP y el de agente.
- **`layouts`:** `createLayoutPieceRegistry` (duplicados, rutas, regiones y atomicidad) y `validateLayout` (cada `kind` y la cardinalidad).
- **Migración:** idempotencia.
- **Dibujo:** verificación manual en el navegador (sin pruebas que repitan el marcado del layout).

## Orden de entrega

1. Dominio y parse en `documents`.
2. Persistencia y regeneración del frontmatter.
3. Registro y validación en `layouts`; definiciones de `navigation` y `documents`; composición en `Application` y `NanobookModule`.
4. Camino de escritura: DTO, mapeador, zod de agente, editor, validación, copia al crear y errores.
5. `Layout` dibuja desde `layout`; las cuatro páginas pasan sus `placements`.
6. Migración.
7. Retirar `createLayoutRegions`, `LayoutPiece`, `NavigationLayoutModule` y `DocumentsLayoutModule`, con sus pruebas (`LayoutRegions.test.ts` y los dos `layoutPieces.test.ts`). Actualizar los README de `layouts`, `documents`, `navigation` y `nanobooks`.

## Fuera de alcance

- Herencia o cascada desde índices y presets por nanobook.
- Herramienta para aplicar un layout a un subárbol.
- Props nuevas en las piezas existentes (p. ej. profundidad del TOC).
- Layout declarado por páginas fuera de `documents`.
