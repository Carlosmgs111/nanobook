# Navigation

> Construye y cachea, por nanobook, el grafo de documentos (árbol, dependencias) y lo sirve como `NavigationService` (breadcrumbs, sidebar, hijos, invalidación) más los componentes de sidebar, breadcrumb e índice.

**Nivel:** Capa superior  ·  **Entornos:** server / browser

## Qué hace
- Construye un `DocumentsGraph` a partir de los documentos que `documents.viewDocuments` entrega para quien mira (árbol padre/hijo ordenado por `position` y título, más aristas de dependencia).
- Cachea el grafo por nanobook y por la visibilidad que decidió documents (`full` / `restricted`), en memoria local o en la Runtime Cache de Vercel, y descarta los grafos del nanobook al recibir `DocumentCreated`, `DocumentUpdated` o `DocumentDeleted`.
- Entrega un `NavigationService` por petición con `getHref`, `getBreadcrumbs`, `getSidebarEntries`, `getParentEntry`, `getImmediateChildren`, `getDocumentIdByPath` y `getInvalidatedIds`.
- Calcula la invalidación en cascada por el grafo (tipos de arista `parent-child`, `sibling-order`, `internal-link`).
- Aporta la UI, que se resuelve sola a partir de la petición (el libro de la URL y quien mira) y no se dibuja fuera de un libro: `Breadcrumb` y `SidebarNav` son las piezas `breadcrumb` y `navigation` del layout (definidas en `server/layoutPieces.ts`); el documento decide en qué región van (por defecto `header-bottom` y `left-side`; desplegar el lateral en vista angosta es del layout) e `IndexList` es el bloque `index-list` del documento (`NavigationBlocksModule`). Es opcional: solo lo importan las raíces de composición (`Application.ts` y el `worker-entry.ts` de la vista previa; lo vigila `boundary.test.ts`). Sin componerlo, `app.navigationModule` es `null`, `resolveNavigation` devuelve `null`, las piezas no se dibujan y una cerca `index-list` se ve como un bloque de código.
- NO hace: persistir documentos, decidir acceso ni redactar documentos protegidos (lo hace `documents`; navigation no conoce `secured` más allá de mostrar el candado), renderizar Markdown ni la tabla de contenidos (el TOC es una pieza de documents en la región `right-side`).

## Cómo está construido
```text
navigation/
  server/
    index.ts                          # NavigationModule (resolve(request, nanobookSlug), memoizado por petición) + NavigationBook, NavigationIdentities, ResolvedNavigation
    domain/types.ts                   # NavigationNode, Crumb, ParentEntry, DocumentsGraph (puerto), NavigationService (contrato), DocumentChange, InvalidationResult, DependencyEdge/Kind, snapshot
    application/
      NavigationService.ts            # vista con opciones { rootPath, basePath }
      NavigationGraphCache.ts         # puerto: getOrCreate(nanobookId, visibility, build) / invalidate(nanobookId) (+ CachedNavigationGraph.toSnapshot)
    infraestructure/
      DocumentsGraph.ts               # construye nodos, padres, hijos y aristas; toSnapshot/fromSnapshot
      InMemoryNavigationGraphCache.ts # nanobookId -> visibility -> grafo
      VercelNavigationGraphCache.ts   # namespace "nanobook-navigation-graph-v2", clave `<nanobookId>:<visibility>`, tag `navigation:<nanobookId>`, TTL 300 s, deduplica con `pending`
      createNavigationGraphCache.ts   # VERCEL === "1" -> Vercel; si no, memoria
  browser/
    index.ts                          # NavigationBlocksModule (bloque index-list)
    blocks.ts                         # indexListBlock
    ui/resolveNavigation.ts           # lo usan los componentes en su frontmatter: getApp().navigationModule?.resolve(Astro.request, context.nanobookSlug)
    components/Breadcrumb/            # Breadcrumb.astro (prop `context`; el layout coloca la franja)
    components/SidebarNav/            # SidebarNav (prop `context`; no se dibuja sin él), SidebarList, SidebarHeader, SidebarModeToggle (modo contraído; se guarda en la cookie `nanobook-sidebar-mode`, que `SidebarNav` lee en el servidor para entregarlo ya plegado o desplegado), ToolTip
    components/IndexList/             # IndexList.astro (bloque; recibe `context` del cuerpo del documento), DocumentIndex.astro (con su `index-card.css`)
```

- **Domain:** solo tipos. `NavigationNode` separa identidad estable (`id`) de ruta pública mutable (`path`).
- **Application:** `NavigationService` es una vista sin estado sobre un grafo; `getHref` usa `basePath` (`/n/<slug>`) y `rootPath` fija el contexto de breadcrumbs/sidebar. `NavigationModule.resolve` fija ambos (`rootPath: "index"`, `basePath: /n/<slug>`), obtiene quién mira y qué libro es de sus `NavigationIdentities`, lo resuelve una sola vez por petición (`WeakMap<Request, …>` por slug) y nunca falla: los componentes lo resuelven durante el render, cuando la respuesta puede haber empezado a enviarse. Si no puede identificar el libro registra el error y devuelve `null`; si falla el grafo, entrega una navegación vacía del libro.
- **Puertos y adaptadores:** `NavigationGraphCache` -> `InMemoryNavigationGraphCache` / `VercelNavigationGraphCache`. `visibility` es opaca para navigation: solo separa grafos con contenido distinto. El grafo se serializa como snapshot (`nodes` sin `children`, `edges`) y se reconstruye con `DocumentsGraph.fromSnapshot`. `invalidate` expira por tag todos los grafos del nanobook; en Vercel, una construcción iniciada antes de la invalidación no guarda su resultado (contador de generación por instancia).
- **Eventos:** consume `DocumentCreated`, `DocumentUpdated`, `DocumentDeleted` (de `documents/server/domain/events`) para invalidar; ignora los que no traen `nanobookId`. No reconstruye en el evento: construir exige una vista, y una vista pertenece a un lector. No emite.
- **Persistencia/caché:** sin base de datos propia; solo la caché del grafo.
- **Librerías:** `@vercel/functions` (`getCache`).

## Cómo se usa
- Punto de entrada: `server/index.ts`. `Application` hace `NavigationModule.create(nanobookModule.documentModule, eventBus, { viewerFor, bookFor })`: de documents solo necesita `viewDocuments`; `viewerFor` lo aporta `auth` (`authServerModule.viewerFor`) y `bookFor`, `nanobooks` (`nanobookModule.bookFor`, que solo identifica un libro que quien mira puede leer). Navigation no importa `auth` ni `nanobooks`: depende del contrato `NavigationIdentities`. Puede recibir una caché distinta como cuarto argumento.
- `Application` registra además `navigationLayoutPieces` en el registro de piezas del layout y hace `NavigationBlocksModule.create(renderingModule.blocks)` (este también en el Worker de la vista previa). Ni las páginas ni los layouts importan navigation: los layouts dibujan las regiones que declara el documento y los índices declaran el bloque.

````markdown
```index-list
```
````

- Cada componente (`SidebarNav`, `Breadcrumb`, `IndexList`) recibe el `DocumentPageContext` de documents como prop `context` (los dos primeros desde las regiones del layout; `IndexList`, desde el cuerpo del documento, que lo reenvía a sus bloques) y llama a `resolveNavigation(Astro.request, context)`; los tres reciben la misma navegación (`{ book, service }` o `null`) y documents, nanobooks y la sesión se consultan una vez por página. Toman el documento de `context.documentPath`. Sin contexto (páginas del proyecto) o si quien mira no puede leer el libro, no hay navegación y ni `SidebarNav` ni `Breadcrumb` se dibujan (sin `SidebarNav`, el layout tampoco muestra el disparador del lateral). `DocumentIndex` y `SidebarList` reciben el servicio de su componente padre.
- Rutas HTTP propias: ninguna; la navegación se resuelve en SSR dentro de las páginas.

## Dependencias
- **Depende de:** `documents` (`DocumentModule.viewDocuments`, entidad `Document`, `DocumentMetadata` y eventos de documento); `authorization` (solo el tipo `Subject`, que reenvía a documents); `shared` (`Result`, `EventBus`, `EventBusError`).
- **Lo usan:** `application` (composición), `layouts` (`Layout`, `LayoutShell`, `Header`), `documents/browser/ui/pages` (colocan `IndexList`) y `theme` (pruebas de estilos de sus componentes).
- Acoplamientos a vigilar: `domain/types.ts`, `DocumentsGraph` y los eventos importan tipos y clases del dominio de `documents` (el módulo depende de la capa de dominio de otro); los componentes `.astro` de `navigation/browser/ui` acceden al módulo solo desde su frontmatter, a través de `resolveNavigation` (que usa `getApp`: un *service locator*, porque Astro no inyecta dependencias en los componentes); sus `<script>` de cliente no deben importar valores de servidor.

## Seguridad y autorización
- No registra políticas ni usa `Authorizer`. Recibe los documentos ya acotados al lector por `documents.viewDocuments`: quien escribe sobre el nanobook ve todo (`full`); el resto, los protegidos redactados con `Document.redacted()` (`restricted`). Navigation nunca tiene datos que el lector no pueda ver.
- Cada grafo cacheado contiene solo una visibilidad y se comparte entre los lectores de esa visibilidad. La visibilidad la fabrica documents junto con los documentos (`DocumentsView`): navigation no puede pedir `full` por su cuenta.
- Quien mira es el `Subject` de la petición (`auth.viewerFor`), el mismo con el que la página decide sus acciones de edición: el dueño de un nanobook público ve su navegación `full`.
- El libro solo se identifica si quien mira puede leerlo (`nanobooks.bookFor` autoriza `read`); si no, no hay navegación.
- El acceso al nanobook en sí lo decide `NanobookAccessPolicy` (módulo `nanobooks`) antes de llegar a la navegación.

## Pruebas
- Junto al código: `server/application/{NavigationService,NavigationModule}.test.ts`, `server/infraestructure/{DocumentsGraph,VercelNavigationGraphCache}.test.ts`, `browser/components/IndexList/DocumentIndex.test.ts`, `browser/blocks.test.ts`, `browser/ui/resolveNavigation.test.ts`, `boundary.test.ts`; además `theme/browser/ui/styles/themeStyles.test.ts` lee sus componentes.
- Ejecutar: `npx vitest run src/navigation`. Cubren cálculo de invalidación, breadcrumbs y sidebar, grafos por visibilidad, invalidación por eventos y la caché Vercel (tags, generación). La redacción se prueba en `documents` (`ViewDocuments.test.ts`). Los `.astro` se prueban con `npm run test:astro`.

## Decisiones y límites conocidos
- La redacción de documentos protegidos es de `documents`: antes navigation la aplicaba (`restrictSecuredNavigation`, con una lista propia de campos a borrar) por encargo de la página. Pasó a documents para que cualquier módulo que liste documentos reciba la misma protección sin reimplementarla.
