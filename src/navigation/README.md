# Navigation

> Construye y cachea, por nanobook, el grafo de documentos (árbol, dependencias) y lo sirve como `NavigationService` (breadcrumbs, sidebar, hijos, invalidación) más los componentes de sidebar, breadcrumb e índice.

**Nivel:** Capa superior  ·  **Entornos:** server / browser

## Qué hace
- Construye un `DocumentsGraph` a partir de los documentos que `documents.viewDocuments` entrega para quien mira (árbol padre/hijo ordenado por `position` y título, más aristas de dependencia).
- Cachea el grafo por nanobook y por la visibilidad que decidió documents (`full` / `restricted`), en memoria local o en la Runtime Cache de Vercel, y descarta los grafos del nanobook al recibir `DocumentCreated`, `DocumentUpdated` o `DocumentDeleted`.
- Entrega un `NavigationService` por petición con `getHref`, `getBreadcrumbs`, `getSidebarEntries`, `getParentEntry`, `getImmediateChildren`, `getDocumentIdByPath` y `getInvalidatedIds`.
- Calcula la invalidación en cascada por el grafo (tipos de arista `parent-child`, `sibling-order`, `internal-link`).
- Aporta la UI: `SidebarNav`, `Breadcrumb` e `IndexList`/`DocumentIndex`, que se resuelven solos a partir de las identidades del libro y de quien mira, y el contrato `NavigationContext`.
- NO hace: persistir documentos, decidir acceso ni redactar documentos protegidos (lo hace `documents`; navigation no conoce `secured` más allá de mostrar el candado), renderizar Markdown ni la tabla de contenidos (el TOC vive en `documents/browser/ui/components/TableOfContents/`).

## Cómo está construido
```text
navigation/
  server/
    index.ts                          # NavigationModule (resolve(request, { nanobook, viewer }), memoizado por petición) + NavigationBook + reexports de tipos
    domain/types.ts                   # NavigationNode, Crumb, ParentEntry, DocumentsGraph (puerto), NavigationService (contrato), DocumentChange, InvalidationResult, DependencyEdge/Kind, snapshot
    application/
      NavigationService.ts            # vista con opciones { rootPath, basePath }
      NavigationGraphCache.ts         # puerto: getOrCreate(nanobookId, visibility, build) / invalidate(nanobookId) (+ CachedNavigationGraph.toSnapshot)
    infraestructure/
      DocumentsGraph.ts               # construye nodos, padres, hijos y aristas; toSnapshot/fromSnapshot
      InMemoryNavigationGraphCache.ts # nanobookId -> visibility -> grafo
      VercelNavigationGraphCache.ts   # namespace "nanobook-navigation-graph-v2", clave `<nanobookId>:<visibility>`, tag `navigation:<nanobookId>`, TTL 300 s, deduplica con `pending`
      createNavigationGraphCache.ts   # VERCEL === "1" -> Vercel; si no, memoria
  browser/ui/
    NavigationContext.ts              # { section: "project" } | { section: read|edit|new|preview, book: NavigationBook, viewer: Subject }
    resolveNavigation.ts              # lo usan los componentes en su frontmatter: getApp().navigationModule.resolve(Astro.request, …)
    components/Breadcrumb.astro
    components/SidebarNav/            # index, SidebarList, SidebarHeader, SidebarModeToggle, OpenSidebar, CloseSidebar, ToolTip
    components/IndexList/             # index.astro, DocumentIndex.astro
```

- **Domain:** solo tipos. `NavigationNode` separa identidad estable (`id`) de ruta pública mutable (`path`).
- **Application:** `NavigationService` es una vista sin estado sobre un grafo; `getHref` usa `basePath` (`/n/<slug>`) y `rootPath` fija el contexto de breadcrumbs/sidebar. `NavigationModule.resolve` fija ambos (`rootPath: "index"`, `basePath: /n/<slug>`), construye el servicio una sola vez por petición (`WeakMap<Request, …>` por lector y libro) y, si falla, registra el error y entrega una navegación vacía: los componentes la resuelven durante el render, cuando la respuesta puede haber empezado a enviarse.
- **Puertos y adaptadores:** `NavigationGraphCache` -> `InMemoryNavigationGraphCache` / `VercelNavigationGraphCache`. `visibility` es opaca para navigation: solo separa grafos con contenido distinto. El grafo se serializa como snapshot (`nodes` sin `children`, `edges`) y se reconstruye con `DocumentsGraph.fromSnapshot`. `invalidate` expira por tag todos los grafos del nanobook; en Vercel, una construcción iniciada antes de la invalidación no guarda su resultado (contador de generación por instancia).
- **Eventos:** consume `DocumentCreated`, `DocumentUpdated`, `DocumentDeleted` (de `documents/server/domain/events`) para invalidar; ignora los que no traen `nanobookId`. No reconstruye en el evento: construir exige una vista, y una vista pertenece a un lector. No emite.
- **Persistencia/caché:** sin base de datos propia; solo la caché del grafo.
- **Librerías:** `@vercel/functions` (`getCache`).

## Cómo se usa
- Punto de entrada: `server/index.ts`. `Application` hace `NavigationModule.create(nanobookModule.documentModule, eventBus)`; solo necesita `viewDocuments` (`Pick<DocumentModule, "viewDocuments">`) y puede recibir una caché distinta como tercer argumento.
- Las páginas solo entregan las identidades que se conocen al atender la petición, el libro y quien mira; ni construyen la navegación ni deciden la redacción:

```astro
---
const navigationBook = { id: nanobook.getId(), slug: nanobook.getSlug(), name: nanobook.getName() };
const viewer = Subject.of(user?.id);
---
<Layout navigationContext={{ section: "read", book: navigationBook, viewer }}>
  <IndexList book={navigationBook} viewer={viewer} … />
</Layout>
```

- `Layout`/`LayoutShell`/`Header` solo reenvían `NavigationContext`. Cada componente (`SidebarNav`, `Breadcrumb`, `IndexList`) llama a `resolveNavigation(Astro.request, book, viewer)`; los tres reciben el mismo servicio y documents se consulta una vez por página. `SidebarNav` sin libro (páginas del proyecto) no se muestra. `DocumentIndex` y `SidebarList` reciben el servicio de su componente padre.
- Quien pide la navegación: los componentes de `navigation/browser/ui`, con las identidades que les pasan `documents/browser/ui/pages/{DocumentPage,EditPage,NewPage,PreviewPage}.astro`.
- Rutas HTTP propias: ninguna; la navegación se resuelve en SSR dentro de las páginas.

## Dependencias
- **Depende de:** `documents` (`DocumentModule.viewDocuments`, entidad `Document`, `DocumentMetadata` y eventos de documento); `authorization` (solo el tipo `Subject`, que reenvía a documents); `shared` (`Result`, `EventBus`, `EventBusError`).
- **Lo usan:** `application` (composición), `layouts` (`Layout`, `LayoutShell`, `Header`), `documents/browser/ui/pages` (pasan `book` y `viewer`) y `theme` (pruebas de estilos de sus componentes).
- Acoplamientos a vigilar: `domain/types.ts`, `DocumentsGraph` y los eventos importan tipos y clases del dominio de `documents` (el módulo depende de la capa de dominio de otro); los componentes `.astro` de `navigation/browser/ui` acceden al módulo solo desde su frontmatter, a través de `resolveNavigation` (que usa `getApp`: un *service locator*, porque Astro no inyecta dependencias en los componentes); sus `<script>` de cliente no deben importar valores de servidor.

## Seguridad y autorización
- No registra políticas ni usa `Authorizer`. Recibe los documentos ya acotados al lector por `documents.viewDocuments`: quien escribe sobre el nanobook ve todo (`full`); el resto, los protegidos redactados con `Document.redacted()` (`restricted`). Navigation nunca tiene datos que el lector no pueda ver.
- Cada grafo cacheado contiene solo una visibilidad y se comparte entre los lectores de esa visibilidad. La visibilidad la fabrica documents junto con los documentos (`DocumentsView`): navigation no puede pedir `full` por su cuenta.
- El dueño de un nanobook público ve la navegación `restricted`: la ruta pública no resuelve la sesión y entrega un `Subject` anónimo.
- El acceso al nanobook en sí lo decide `NanobookAccessPolicy` (módulo `nanobooks`) antes de llegar a la navegación.

## Pruebas
- Junto al código: `server/application/{NavigationService,NavigationModule}.test.ts`, `server/infraestructure/{DocumentsGraph,VercelNavigationGraphCache}.test.ts`, `browser/ui/components/IndexList/DocumentIndex.test.ts`; además `layouts/components/Header.test.ts` y `theme/browser/ui/styles/themeStyles.test.ts` leen sus componentes.
- Ejecutar: `npx vitest run src/navigation`. Cubren cálculo de invalidación, breadcrumbs y sidebar, grafos por visibilidad, invalidación por eventos y la caché Vercel (tags, generación). La redacción se prueba en `documents` (`ViewDocuments.test.ts`). Los `.astro` se prueban con `npm run test:astro`.

## Decisiones y límites conocidos
- La redacción de documentos protegidos es de `documents`: antes navigation la aplicaba (`restrictSecuredNavigation`, con una lista propia de campos a borrar) por encargo de la página. Pasó a documents para que cualquier módulo que liste documentos reciba la misma protección sin reimplementarla.
