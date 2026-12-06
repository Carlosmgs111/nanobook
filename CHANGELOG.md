# Changelog

Todos los cambios notables de este proyecto se documentarán en este archivo.

El formato está basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/),
y este proyecto adhiere a [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

- **Removed:** el contrato `NavigationContext` (`{ section }`) y la prop `navigationContext` de `Layout`/`LayoutShell`/`Header`. Mezclaba dos decisiones: si la página está en un libro y cómo se llama la última miga. Lo primero se resuelve desde la petición, como `SidebarNav`: `OpenSidebar` y `Breadcrumb` no se dibujan cuando `resolveNavigation` devuelve `null`, así que el Header ya no puede mostrar el botón de la barra lateral sin barra. `Breadcrumb` recibe `class` para que el padre coloque la franja. Lo segundo desaparece: las páginas de edición, nuevo documento y vista previa ya no añaden la miga «Editar», «Nuevo documento» o «Vista previa»; la última miga es siempre el documento, y navigation deja de enumerar las pantallas de documents. **Changed:** el control de ancho del contenido (`ContentWidthToggle`) es del layout y se muestra en todas las páginas, no solo dentro de un libro.

- **Changed:** el autorizador memoiza sus decisiones por `Subject`: la misma pregunta del mismo sujeto se evalúa una sola vez, así navigation y `DocumentPage` (que comparten el `Subject` de `viewerFor`) ya no repiten `write` sobre la colección de documentos. Las decisiones se liberan con el `Subject`; un fallo técnico no se memoiza y `register` descarta lo memoizado. Queda escrita la regla que lo hace seguro: un `Subject` vive una sola petición.

- **Removed:** el código del navegador que aplazaba la sesión y comprobaba al dueño, que ya nada activaba: `AuthStatusController`, la prop `deferSessionUi` de `Layout`/`LayoutShell` (`data-auth-deferred`), la prop `ownerId` de `DocumentActionLink` e `IndexList` (`data-auth-owner-only`), `SpreadsheetContext.ownerId`, `canSaveSpreadsheet` y `AuthModule.getAuthenticatedSession` del navegador (`signOut` usa `HttpAuthApi` directamente; `CachedAuthSessionReader` sigue sirviendo a `AuthFormController`). La isla de `spreadsheets` muestra el botón de guardar si recibe `context`.

- **Changed:** los componentes de navigation se resuelven solos a partir de la petición; nadie les propaga identidades. `NavigationModule.resolve(request, nanobookSlug)` devuelve `{ book, service }` o `null` y obtiene quién mira y qué libro es de `NavigationIdentities`, que `Application` compone con `auth.viewerFor` y el nuevo `nanobooks.bookFor` (`IdentifyNanobook`: identidad `{ id, slug, name }` solo si quien mira puede leer el libro, memoizada por petición). `AuthServerModule.getSession` se memoiza por petición y añade `viewerFor(request)` (un `Subject` perezoso por petición). `SidebarNav`, `Breadcrumb` e `IndexList` ya no reciben `book` ni `viewer`, y `NavigationContext` vuelve a ser solo `{ section }`. La ruta de lectura lee siempre la sesión: `DocumentPage` decide `canEdit` con el lector de la petición y desaparecen `deferOwnerActions`, el aplazamiento de la sesión al navegador y el `ownerId` en el HTML. **Fixed:** el dueño de un nanobook público veía la navegación redactada y las acciones de edición dependían de una comprobación en el navegador.

- **Changed:** navigation se compone sola a partir de las identidades del libro y de quien mira. `NavigationModule.getNavigation` se sustituye por `resolve(request, { nanobook, viewer })`, que construye el servicio una sola vez por petición (por lector y libro) y nunca falla: registra el error y entrega una navegación vacía, porque los componentes la resuelven durante el render. `NavigationBook` añade `name`. `SidebarNav`, `Breadcrumb` e `IndexList` reciben `book` y `viewer` en lugar de `navigationService` y lo resuelven con `resolveNavigation`; `NavigationContext` pasa a `{ section: "project" } | { section, book, viewer }` (desaparece `BookNavigationContext` y el `href` del libro lo calcula navigation). `Layout`, `LayoutShell` y `Header` dejan de recibir `navigationService` y las páginas de documentos ya no llaman a navigation: solo construyen el libro y el `Subject`. Lo que ve cada lector no cambia.

- **Changed:** ninguna capacidad pública de `nanobooks` entrega un nanobook sin autorizar. `NanobookModule` deja de exponer `getNanobookBySlug` y `getNanobookById`, que devolvían el nanobook completo (dueño, visibilidad, ajustes) aunque fuera privado; quedan como piezas internas de `NanobookRouteGuard` y `ReadableNanobooks`, que autoriza `read`. Ningún consumidor externo las usaba.

- **Changed:** ninguna capacidad pública de `documents` entrega datos sin autorizar. `DocumentModule` deja de exponer `getDocument` y `getAllDocuments` (quedan como piezas internas de los casos de uso que autorizan) y añade `readDocumentForWrite` (`ReadDocumentForWrite`: pregunta `write` sobre el documento antes de leerlo y solo entonces dice si existe). `resolveWriteRoute` devuelve `{ document }` y las páginas `EditPage`, `NewPage` y `PreviewPage` lo reciben por props en lugar de leerlo; un documento inexistente pasa de error 500 a 404. `spreadsheets` lee con `readDocumentForWrite` y `SaveSpreadsheet` deja de autorizar por su cuenta (ya no pregunta por recursos `document`; `SpreadsheetsServerModule.create` ya no recibe el `Authorizer`). `nanobooks` aprovisiona la raíz solo con `createDocument` y trata `DocumentAlreadyExistsError` (ahora exportado) como éxito.

- **Changed:** las guardas de páginas (`NanobookRouteGuard`, `DocumentRouteGuard`) responden con la nueva `accessDeniedPageResponse(reason)` de `authorization`, en texto plano y común a todos los módulos: 401 «Autenticación requerida», 403 «No tienes permiso sobre este recurso», 404 «Recurso no encontrado». Los status no cambian; los textos «Nanobook not found» y «No tienes permiso de edición sobre el nanobook» desaparecen y `documents` ya no conoce el texto de `nanobooks` para que sus 404 coincidan.

- **Changed:** cada guarda pregunta solo por recursos de su dominio. `documents` deja de preguntar por `nanobook`: `authorizeNanobookRead`/`authorizeNanobookWrite` se sustituyen por `authorizeDocumentsRead`/`authorizeDocumentsWrite` sobre el recurso de colección `documentsResource(nanobookId)` (`type: "document"`, `attributes.collection`), en el que `DocumentPasswordPolicy` se abstiene y la regla del nanobook llega por `NanobookAccessPolicy`. `resolveWriteRoute` recibe `path` y pregunta `write` sobre el documento; `DocumentPage` obtiene `canEdit` de la nueva capacidad `documentModule.canWriteDocuments`; `UnlockDocument` autoriza por dentro (la ruta `unlock.ts` ya no llama al `Authorizer`). **Fixed:** `ReadDocument` respondía `not-found` sin autorizar cuando el documento no existía, así que en un nanobook privado se distinguía un documento existente («Nanobook not found») de uno inexistente («Document not found»), y lo mismo para los agentes; ahora solo informa `not-found` a quien puede leer los documentos del nanobook.

- **Changed:** la autorización de lectura del nanobook pasa a `documents`, que la pregunta una sola vez en cada lectura y ya no confía en el llamador. `authorizeDocumentRead` consulta siempre al `Authorizer` (`read` sobre el documento: `NanobookAccessPolicy` decide el libro y `DocumentPasswordPolicy` la contraseña) y devuelve `denied` con su motivo; `ReadDocument` añade el resultado `{ kind: "denied", reason }`; `ListReadableDocuments` autoriza el nanobook y devuelve `{ kind: "listed" | "denied" }`; `ViewDocuments` entrega una vista `denied` vacía a quien no puede leer el libro. `ListDocumentsForActor` y `ReadDocumentForActor` dejan su propio `authorizer.require` y traducen `denied` a `AccessDeniedError`. `nanobookModule.resolveRoute` deja de autorizar: solo resuelve el slug (404) y, en escritura, exige sesión antes de buscarlo (401). `DocumentRouteGuard` traduce la decisión a HTTP: una lectura denegada es 404 y la nueva `documentModule.resolveWriteRoute` responde 401/403/404 en las páginas de edición. Respuestas y reglas iguales para el usuario.

- **Changed:** `documents` decide y aplica la redacción de documentos protegidos para los demás módulos. Nueva capacidad `documentModule.viewDocuments.execute(nanobookId, subject)`, que devuelve un `DocumentsView` (`visibility: "full" | "restricted"`, `list()`): quien escribe sobre el nanobook ve todo y el resto recibe los protegidos con `Document.redacted()`. `navigation` la consume en lugar de `getAllDocuments`: `getNavigation({ nanobook: { id, slug }, viewer })` fija `rootPath`/`basePath`, cachea un grafo por nanobook y visibilidad e invalida (en vez de reconstruir) al recibir eventos de documento; el puerto `NavigationGraphCache` pasa a `getOrCreate(nanobookId, visibility, build)` / `invalidate(nanobookId)` y la caché de Vercel a `nanobook-navigation-graph-v2` con expiración por tag. Se elimina `restrictSecuredNavigation`; las páginas de documento solo pasan el libro y quien mira. Lo que ve cada lector no cambia. **Fixed:** `Document.redacted()` conserva `draft`, de modo que un borrador protegido redactado no aparece en listados (afectaba también a `ListReadableDocuments`).

- **Changed:** la lectura de un documento para su página pasa a `documents` (`DocumentRouteGuard`, en `infraestructure/rest/`, expuesta como `documentModule.resolveDocumentRoute`): lee el grant de la cookie, llama a `readDocument` y fija status y cabeceras en `Astro.response`, o devuelve el 404. `grantsFromCookieHeader` deja de exportarse. **Fixed:** `Cache-Control: no-store` se fijaba en `DocumentPage.astro`, después de que Astro creara la respuesta, así que solo llegaba en los desafíos; ahora se fija en toda lectura.

- **Changed:** la guarda de acceso de las páginas de un nanobook pasa de `application/server/resolveNanobookRoute` a `nanobooks` (`NanobookRouteGuard`, en `infraestructure/rest/`) y se expone como `app.nanobookModule.resolveRoute(slug, permission, resolveSession)`. Recibe la sesión como función, de modo que `nanobooks` no depende de `auth`; las respuestas (401/403/404 en texto plano) y las reglas no cambian.

- **Removed (BREAKING):** los documentos proxy (`ref`) salen de `documents`, que queda a cargo solo del ciclo de vida y el acceso de los documentos. Se eliminan `ProxyParser`, `DocumentReference`, el puerto `ReferenceResolver` y sus adaptadores (`Internal`, `LocalFile`, `GitHub`), `shared/github/api.ts` y la variable `GITHUB_TOKEN`. `GetDocument` y `GetAllDocuments` leen un solo documento (`executeChain` y `executeRaw` desaparecen; `nanobooks` y `spreadsheets` usan `getDocument.execute`). La protección por contraseña evalúa un solo documento: `documentResource` envía `attributes.secured` en lugar de `securedIds` y `DocumentPasswordPolicy` comprueba el grant del propio recurso. `ref` deja de existir en `DocumentMetadata`, en los DTO de escritura, en el editor (modo «solo frontmatter») y en el grafo de navegación (arista `proxy-target`). Un documento que aún tenga `ref` en base se muestra con su propio cuerpo.

- **Removed:** la instrumentación de tiempos por fase que se añadió para buscar el cuello de botella del renderizado: `DocumentTimingObserver` (`GetDocument.execute`/`executeChain`, `ReadDocumentInput.observeTiming`), `NanobookRouteTimingObserver` (el quinto parámetro de `resolveNanobookRoute`, que pasa a ser `(app, request, slug, permission, responseHeaders?)`) y las mediciones de `pages/n/[nanobookSlug]/[...slug]/index.astro` y `DocumentPage.astro`. `Server-Timing` conserva solo `app-total`, que añade el middleware.

- **Changed:** `documents` concentra sus guardas de acceso en `application/access/documentAccess.ts`: `requireDocumentWrite` (y el tipo `DocumentWriteAccessError`) sustituye la petición `write` repetida en `CreateDocument`, `UpdateDocument`, `DeleteDocument` y la administración de contraseñas, y `authorizeDocumentRead` sustituye la decisión de lectura duplicada en `ReadDocument` y `ListReadableDocuments`. `SetDocumentPassword`, `ClearDocumentPassword` y `loadWritableDocument` se unen en `DocumentPasswordAdmin` (`set`/`clear`), y `DocumentAccessAdminController` recibe solo ese caso de uso. `ListReadableDocuments` lista a través de `GetAllDocuments.executeChain`. Sin cambios de comportamiento.

- **Fixed:** el middleware acepta también el origen loopback que ve el servidor (`localhost`, `127.0.0.1`, `[::1]`) además del de `BETTER_AUTH_URL`, para poder hacer mutaciones por `localhost` cuando `BETTER_AUTH_URL` apunta a un túnel público.

- **Added:** `astro.config.mjs` permite en el servidor de desarrollo el host de `BETTER_AUTH_URL` (`server.allowedHosts`), para usar la aplicación detrás de un túnel público.
- **Added:** `spreadsheets` registra las guías de uso `spreadsheet` y `spreadsheet-totals` (plantilla, límites de celdas y comportamiento de los totales) en el catálogo de `get_guide`; `SpreadsheetsServerModule.create` recibe `agentModule.registerGuides`.

- **Fixed:** `create_document` y `update_document` devuelven el documento con la misma forma que `get_document` (`documentId`, `revision`, `path`, `metadata`…), no el objeto de dominio sin depurar; la descripción de `create_nanobook` aclara que un slug propio ya existente devuelve ese nanobook.

- **Added:** las herramientas de agente entregan el error que cada módulo decide. `AgentToolError` (`code`, `message`) y `withToolErrors(tools, traductor)` (`shared/server/agents`) envuelven el registro de un módulo para traducir los fallos de sus handlers; `McpToolRegistry` entrega un `AgentToolError` tal cual (`{ code, error }`) y mantiene el 500 genérico para cualquier otro fallo. `authorization` aporta `accessToolError` (los mismos mensajes fijos que `accessErrorResponse`: 401, 403, 404, 401 con contraseña y 500 sin exponer la causa); `nanobooks` traduce `NanobookNotFoundError` (404), `NanobookSlugAlreadyTakenError` (409) y los errores de validación (400), y `documents` los de documento (400, 404, 409 y un aviso de revisión con la actual). Sustituye al mapeo de errores que se había retirado; `agents` sigue sin importar errores de ningún módulo.

- **Changed:** `agents/application` pierde los casos de uso `RegisterTools` y `RegisterGuides`, que solo reenviaban la llamada al puerto. Ahora `RegisterTools` (tipos de `agents/server`) es el propio puerto `ToolRegistrar` y `RegisterGuides` es su parte de registro de `GuideCatalog` (que une los antiguos `GuideRegistrar` y `GuideReader`), con `register(...)` en lugar de `define(...)`, y `AgentModule` entrega `McpToolRegistry` e `InMemoryGuideCatalog` tipados como ellos. La API que ven los módulos no cambia. `GetGuide` queda como único caso de uso.

- **Changed:** las definiciones de los bloques financieros pasan al entorno `shared` de `financial-content`: `blocks.ts` y los seis `*.schema.ts` (`shared/schemas/`) son datos puros que registran tanto el servidor (`FinancialContentServerModule.create`) como el Worker de la vista previa (`FinancialContentModule.create`), de modo que el servidor ya no importa el módulo del navegador. Los componentes `.astro` y su lógica de presentación siguen en `browser/components/`.

- **Changed (BREAKING):** `rendering` y `financial-content` se componen solos, con lo que `Application` deja de llamar a funciones de registro. `RenderingModule.create(eventBus, agentTools, agentGuides, pageCache?)` registra por sí mismo `validate_markdown_blocks` y la guía `markdown-blocks` (`registerRenderingAgentTools` ya no se exporta). `financial-content/server` exporta `FinancialContentServerModule.create(blocks, agentGuides)`, que registra sus bloques y sus guías (`registerFinancialAgentGuides` pasa a ser interno); el Worker de la vista previa sigue usando `FinancialContentModule.create(blocks)`. `AgentModule` se compone antes que `rendering`.

- **Changed (BREAKING):** la validación de bloques de Markdown pasa de `financial-content` a `rendering`, que ya es dueño del registro y de los esquemas de las fences. `validateMarkdownBlocks` y `MarkdownBlockIssue` salen de `rendering/shared`, y `registerRenderingAgentTools(tools, guides, blocks)` (`rendering/server`) registra la herramienta `validate_markdown_blocks` y la guía `markdown-blocks` (qué es un bloque, reglas comunes y flujo de validación). Las fences con un nombre casi correcto ya no dependen de los prefijos fijos `financial-`, `company-` y `price-`: se detectan con los bloques registrados (primer segmento compartido o dos ediciones de distancia), así que cubren también `spreadsheet`. `financial-content` queda solo con sus guías (`registerFinancialAgentTools` pasa a `registerFinancialAgentGuides(guides)`). La regla de aislamiento de `rendering` admite una excepción: la entrada pública de `agents` (`agents/server`), solo para los tipos `RegisterTools` y `RegisterGuides` (`rendering/boundary.test.ts`, `AGENTS.md`).

- **Changed:** `createMcpEndpoint` crea el `createMcpHandler` una sola vez al componer, en lugar de uno por solicitud; la identidad del actor viaja de la solicitud a la fábrica del servidor en el `authInfo` que el handler reenvía, y solo el `McpServer` con sus herramientas se construye por solicitud (`createMcpServer` pasa a ser interno de `createMcpEndpoint`). **Removed:** `financialAuthoringGuide` (la guía monolítica, sustituida por `financialRulesGuide` y `renderFinancialBlockGuide`).

- **Added:** guías de uso que el agente consulta a demanda. Los módulos registran instrucciones de texto con `RegisterGuides.register({ topic, summary, content })` (caso de uso de `agents`, tipo exportado desde `agents/server`; contrato `AgentGuideDefinition` en `shared`), que guarda el puerto `GuideCatalog`, implementado por `InMemoryGuideCatalog`; el agente las lee con la herramienta `get_guide` (sin tema o con uno inexistente devuelve el índice). `AgentModule` expone `registerGuides`; `NanobookModule.create` y `DocumentModule.create` reciben `agentGuides` y `registerFinancialAgentTools(tools, guides, blocks)` también. `financial-content` registra `financial-blocks` (reglas, elección de bloque, flujo y errores) y una guía por bloque con su plantilla; `documents` registra `documents` (con la regla del documento índice) y `nanobooks` registra `nanobooks`. **Changed:** `get_markdown_blocks_guide` desaparece (la sustituye `get_guide`) y las instrucciones del servidor (`NANOBOOK_MCP_INSTRUCTIONS`) quedan breves y remiten a `get_guide`.

- **Changed (BREAKING):** cada módulo registra sus propias herramientas de agente MCP con una única capacidad, `RegisterTools.register(tool)` (caso de uso de `agents`, exportado como tipo desde `agents/server`), que entrega la definición al puerto `ToolRegistrar` que implementa `McpToolRegistry`. `AgentModule.create(authentication, audit?)` recibe `McpAuthentication` (`{ auth, mcpResource }`, que cumple `AuthServerModule`) y expone `registerTools` y `mcpEndpoint`; `audit` solo se sustituye en pruebas. `NanobookModule.create`, `DocumentModule.create` y `registerFinancialAgentTools` reciben `RegisterTools`. Desaparecen `AgentToolService`, `createNanobookMcpServer`, `AgentToolRegistry` (queda `AgentToolDefinition` en `shared`, con `AGENT_SCOPES`, `AgentToolActor` y `AgentAuditTarget`), `registerAuthoringTools` y el puerto `MarkdownBlockAdvisor`; `agents` ya no importa `documents` ni `nanobooks` (`agents/boundary.test.ts`). La lógica de `POST /mcp` pasa de `pages/mcp.ts` a `agents/server/infrastructure/mcp/createMcpEndpoint.ts`; `pages/mcp.ts` queda en una línea (`app.agentModule.mcpEndpoint(request)`) y `auth` expone `authServerModule.mcpResource` (`getMcpResource`). **Added:** `ReadableNanobooks`, `ListDocumentsForActor` y `ReadDocumentForActor` (lecturas autorizadas) y `registerFinancialAgentTools` en `financial-content/server`. Las herramientas MCP conservan nombres y parámetros, salvo `get_markdown_blocks_guide`, que pasa a las guías (`get_guide`). **Removed (temporal):** mientras se simplifica la API, no hay mapeo de errores por módulo (un fallo del `handler` es un 500 genérico) ni avisos añadidos a las respuestas de `create_document`/`update_document` (bloques inválidos y cuerpo escrito en un índice); `baseErrorMapper`, `joinNotes` y `formatBlockIssues` se eliminan (quedan en el historial de git).


- **Changed:** `rendering` carga los lenguajes de Shiki bajo demanda (`rehypeShikiLazy`, en lugar de `@shikijs/rehype` con todos los lenguajes empaquetados). El primer render de cada instancia bajaba de ~4 s locales (~6 s en Vercel) a ~50 ms; el HTML generado es idéntico, por lo que `RENDERER_VERSION` y la caché de páginas no cambian. **Added:** `shiki` como dependencia directa, fijada a la misma versión que usa `@shikijs/rehype`.

- **Changed:** las funciones de Vercel se fijan en `pdx1` (Oregón) con `vercel.json`, la región de la base de producción (`aws-us-west-2`); antes corrían en `iad1` (Virginia) y cada consulta pagaba ~74 ms de trayecto. Los *Preview*, cuya base está en `aws-sa-east-1`, pasan a pagar más latencia por consulta.

- **Changed:** `VercelDocumentSourceCache` (`documents`) deja de usar una clave de versión por nanobook y guarda cada documento como `nanobookId:publicPath` con la etiqueta `nanobook:<id>`; `invalidateNanobook` expira esa etiqueta. Leer un documento cacheado pasa de 2 consultas secuenciales a la caché a 1 (un fallo, de hasta 5 llamadas de red a 2 más la lectura a la base), y el TTL sube de 300 s a 3600 s porque la invalidación ya no depende del tiempo. El namespace pasa a `document:v2`, así que las entradas anteriores se descartan solas.

- **Added:** los escritores pueden guardar en el documento las ediciones de un bloque `spreadsheet` con `readOnly: false` (botón **Guardar cambios**). `spreadsheets/server` usa las capacidades de `documents` y `authorization` por inyección, reescribe solo las celdas cambiadas conservando los comentarios del fence y responde 409 si el documento cambió. `rendering` reenvía a los bloques un `context` opaco que entrega la página solo si el visitante puede escribir.

- **Changed (BREAKING):** la caché de páginas renderizadas pasa de `publishing` a `rendering`, y `PublishingModule` sale del flujo (el módulo se conserva, sin componer). `RenderingModule.create(eventBus)` instancia la caché, expone `pageRenderer` (`render({ id, contentHash, content })` e `invalidate`) y se suscribe por nombre a `document.created`, `document.updated` y `document.deleted` para invalidar. Las páginas llaman a `renderingModule.pageRenderer.renderDocument(document)` en lugar de `publishingModule.pagePublisher.publish`. **Added:** `VercelRenderedPageCache` sobre `getCache` de `@vercel/functions` (clave `pageId:contentHash` y etiqueta por página), la única implementación de la caché de páginas: **Removed** los backends de sistema de archivos, memoria y Redis de las páginas. `boundary.test.ts` admite imports de `src/shared` desde `rendering`.

- **Changed (BREAKING):** cada módulo registra sus propios bloques al componerse, en lugar de una lista central. `RenderingModule.create()` nace con el registro vacío (`createBlockRegistry()` sustituye a `registerBlocks`, y el registro gana `register(definiciones)`, atómico), y `FinancialContentModule.create(blocks)` (`financial-content/browser/index.ts`) registra los bloques financieros y expone `markdownBlockAdvisor`. `Application.ts` y `worker-entry.ts` son raíces de composición independientes que componen los mismos módulos; si un módulo no se compone, sus fences se publican como código. Desaparecen `application/shared/blocks.ts`, `createMarkdownBlockAdvisor` y el barril `financial-content/shared/index.ts`; `counter-demo` se registra con `counterDemoBlock`.

- **Changed (BREAKING):** `rendering` queda aislado y se compone desde `application`. `RenderingModule.create(blockDefinitions)` (`rendering/server/index.ts`) instancia y expone `blocks`, `markdownEngine` y `pieceResolver` (`DocumentPieceResolver`). `rendering/shared` expone `createMarkdownEngine` (Markdown → HTML más `fingerprint`), `registerBlocks`, `createComponentBlocksExtension` y los tipos del contrato; `publishing` y `documents` ya no importan `renderMarkdown` ni la huella: reciben el motor por un puerto propio (`PublishingModule.create(eventBus, markdownEngine)`). `RenderedDocument.astro`, `BlockHost.astro` y `blockComponents.ts` se mueven a `rendering/browser/ui`, y `rendering/boundary.test.ts` vigila que solo se entre por `shared`, `server` y esa carpeta y que `rendering` no importe otros módulos. Desaparecen `createMarkdownExtensions`, `blockRegistry`, `renderedDocumentPieces`, `resolveDocumentPieces` y `fenceLanguages`/`assertUniqueFenceLanguages`. `application/shared/blocks.ts` exporta solo `blockDefinitions`; `createMarkdownBlockAdvisor` recibe el registro por parámetro.

- **Changed (BREAKING):** los bloques de Markdown se registran explícitamente en lugar de descubrirse. `rendering` expone `registerBlocks` y el contrato `ComponentBlockDefinition` pasa a ser `{ name, component, props }` (`component` es la ruta del `.astro`, como texto, para que el Worker de la vista previa cargue el registro sin cargar componentes). Cada módulo exporta la lista de sus bloques (`financial-content/browser/blocks.ts`) y `application/shared/blocks.ts` los registra. El campo `hydrate` desaparece: un componente que debe hidratarse es un `.astro` que declara `client:visible` (o `load`, `idle`) sobre su componente de framework (`PriceChart.astro` + `PriceChartIsland.tsx`, `CounterDemo.astro` + `CounterDemoIsland.tsx`). El host (`BlockHost.astro`) pinta cualquier bloque con una etiqueta dinámica y resuelve la ruta con `import.meta.glob`; si un bloque registrado apunta a un `.astro` inexistente, lanza un error que nombra el bloque y la ruta.

- **Removed:** el generador y el descubrimiento: `blocks:generate` y su encadenado en `dev` y `build`, `scripts/generate-component-blocks.ts`, `discoverBlocks`, `renderHostSource`, `buildGeneratedFiles`, los archivos generados (`ComponentBlockHost.astro`, `ssrBlockNames.ts`) y su prueba de frescura, el glob de `*.block.ts` (`componentBlockDefinitions`), los siete `*.block.ts` y la opción `ssrBlockNames` de `resolveDocumentPieces`. También la prueba que vigilaba las importaciones permitidas de los `.block.ts`: los `.schema.ts` y las listas de bloques deben seguir siendo TypeScript puro, pero ahora solo lo comprueba el build del Worker.

- **Changed:** cada bloque vive en su propia carpeta, `src/<módulo>/browser/components/<Nombre>/`, con su componente, su `Nombre.block.ts`, su `Nombre.schema.ts` y su lógica y pruebas locales (`createPriceChart`, `priceChartSummary`, `ChartGeometry`, `chartView`…). Es un movimiento sin cambios de comportamiento: el HTML renderizado y `ssrBlockNames` no cambian. `FinancialBlockSchemas.ts` se divide en las primitivas comunes (`shared/validation/financialPrimitives.ts`) y un esquema por ficha; `financialBlockProps` recibe ahora el esquema de su bloque. El generador (`discoverBlocks`) y el registro (`import.meta.glob`) buscan en las carpetas, y el generador falla si un `.block.ts` queda suelto en `components/`. La prueba de importaciones permitidas cubre ahora también los `*.schema.ts`.

- **Changed (BREAKING):** un solo mecanismo para renderizar bloques de Markdown, el de Astro. Un bloque se declara con `Nombre.<ext>` + `Nombre.block.ts` y la extensión del componente decide su comportamiento: `.astro` (solo HTML del servidor, sin JavaScript), componente de framework sin `hydrate` (solo servidor) o con `hydrate: "load" | "idle" | "visible"` (isla hidratada). El generador admite `.astro`, escribe la directiva `client:*` como literal por bloque y falla si un `.astro` declara `hydrate` o si la directiva no existe. Se retira el montaje en cliente (`registerComponentBlocks`, `installComponentBlocks`, `mountComponentBlocks`) y las extensiones `financial-content` y `financial-components`; una sola extensión `component-blocks` (versión `2`) resuelve todas las fences, por lo que se invalida la caché de páginas renderizadas.

- **Changed (BREAKING):** las cinco fichas financieras (`company-profile`, `financial-chart`, `financial-metrics`, `financial-news`, `financial-sources`) son ahora componentes `.astro` de solo servidor dentro de `financial-content`, que conserva sus esquemas, formato, guía y validación. Se retiran su parser YAML propio y los renderizadores HAST. El HTML es idéntico al anterior (comprobado con los ejemplos de la guía), salvo que el titular de las noticias ya no recibe un `id` automático. El YAML se lee con `yaml.parse` estándar: se pierde el rechazo de alias, etiquetas y `__proto__` del parser anterior (validación estricta del esquema intacta). `version: 1` sigue siendo opcional; escribir `kind` a mano ahora se ignora en lugar de ser un error. Los errores se muestran en el recuadro en línea genérico, con los mensajes en español del contrato y la ruta del campo. Los `id` de cada ficha se numeran por petición (`Astro.request`). El modelo de vista del gráfico (`createChartView`) es puro y probado; los `.astro` se prueban con la Container API (`npm run test:astro`, `vitest.astro.config.ts`).

- **Changed (BREAKING):** `price-chart` es ahora una isla de React: `price-chart-island` pasa a llamarse `price-chart`, y se elimina el montador de `div` anterior. Mismo esquema de props. La vista previa del editor muestra la fence en lugar del gráfico, y también las fichas financieras, porque el Worker no ejecuta Astro (pendiente).

- **Changed:** el asesor del MCP (guía y validación de bloques) valida contra todas las definiciones registradas, no solo `price-chart`; `validateMarkdownBlocks` recibe ahora las definiciones como parámetro.

- **Fixed:** `DocumentPage` marca `#document-body` con `data-has-blocks` cuando pinta algún bloque, y `DocumentPageController` no lo sustituye por el HTML del Worker en ese caso. Antes solo comprobaba `astro-island`, y un documento con únicamente fichas `.astro` (que no son islas) se habría sustituido por la fence en texto.

- **Fixed:** los componentes de framework (islas) se veían como la fence en texto al abrir un documento recién editado y guardado: `DocumentPageController` sustituía el cuerpo servido por el HTML que el editor guarda en `sessionStorage`, generado por el Worker, que no produce islas. Ahora no sustituye nada cuando el servidor ya pintó alguna isla (`astro-island` dentro de `#document-body`), sea cual sea el contenido guardado, que puede ser de otra versión del código.

- **Added:** (renombrado después a `price-chart`, ver arriba) `price-chart-island`, una versión de `price-chart` como isla de React (SSR más hidratación), con el mismo esquema de props y sin cambios en el original. El servidor entrega la figura con título, el alto exacto del gráfico y un resumen en texto de la serie; el gráfico se dibuja tras hidratar. El dibujo se extrae a `createPriceChart`, compartido con el montador de `price-chart`. Un `*.block.ts` puede ahora importar el `shared/` de su propio módulo, y Vitest transforma JSX para poder probar el renderizado en servidor.

- **Added:** componentes de framework en bloques de Markdown: un componente escrito con la extensión nativa de su librería (`.tsx`, `.jsx`, `.vue`, `.svelte`) junto a un `Nombre.block.ts` (nombre de fence y esquema zod de props) se renderiza en servidor y se hidrata en el navegador como isla de Astro (`client:visible`), intercalado en el orden del documento. `npm run blocks:generate` descubre los pares y genera `ComponentBlockHost.astro` y `ssrBlockNames.ts` (Astro solo hidrata componentes importados directamente en un `.astro`); los archivos generados se versionan y una prueba falla si están desactualizados. Incluye la integración `@astrojs/react` y un componente de demostración `counter-demo`. Ver `arquitectura/bloques-de-componentes` y `arquitectura/componentes-de-framework-islas`.

- **Changed:** la extensión de bloques de componentes rodea con marcadores (`nb:block-start` / `nb:block-end`, props en base64url) los bloques que son hijos directos de la raíz del documento, y `splitComponentBlocks` parte con ellos el HTML cacheado. `DocumentPage` pinta el cuerpo mediante `RenderedDocument`, que conserva el HTML tal cual y convierte en isla solo los bloques de framework válidos; `price-chart`, los bloques anidados y los inválidos conservan su salida anterior. `financial-components` sube a la versión `2`, por lo que se invalida la caché de páginas renderizadas.

- **Changed:** los casos de uso de `nanobooks` se agrupan en dos gestores, `LifeCycle` (actualizar, borrar y cambiar tema) y `Reading` (lecturas y listados), con un archivo de tests por gestor. Las políticas `NanobookAccessPolicy` y `DocumentPasswordPolicy` pasan a `infraestructure/access/` de su módulo, por ser adaptadores del contrato `Policy`. El módulo `authorization` expone `Authorization.register(policy)`: los compositores de módulo registran su política sin compartir un arreglo, y los casos de uso solo reciben `Authorizer`. `AGENTS.md` documenta la regla.

- **Changed:** se reorganiza la capa `application` de `nanobooks` sin cambiar su comportamiento. El puerto `NanobookReadCache` y el error `NanobookNotFoundError` pasan a `domain`, `NanobookAccessPolicy` a `application/access`, y `UpdateNanobook`, `DeleteNanobook` y `SetNanobookTheme` comparten `loadWritableNanobook` (que autoriza antes de cargar) y `saveNanobook`. `CreateNanobook` deja de depender del `DocumentModule` y usa el puerto `NanobookRootDocument`.

- **Changed:** `documents` decide todo acceso a través del módulo `authorization`: la protección por contraseña es la política `DocumentPasswordPolicy` (solo restringe lecturas) y las mutaciones y la administración de contraseñas autorizan con `Authorizer`. Se eliminan el puerto `WriteAccess`, `NanobookWriteAccess`, `canWrite`, `AuthorizeDocumentAccess`, `withNanobookWriteAccess` y los errores `WriteAccessDeniedError` y `DocumentAccessDeniedError`. Las rutas de mutación de documentos y de contraseña responden con los códigos de `accessErrorResponse`: un ajeno sobre un nanobook privado, o uno inexistente, recibe 404 idéntico; sobre uno público, 403. `ReadDocumentResult.via` pasa a `"open" | "protected"`.

- **Changed:** el acceso a nanobooks pasa por completo por el módulo `authorization`: `resolveNanobookRoute`, la página de documento, las herramientas MCP, las rutas de mutación y el adaptador `NanobookWriteAccess` usan `Authorizer`. Se eliminan `AuthorizeNanobook`, `RequireNanobookAccess` y `NanobookAccessDeniedError`. Un usuario ajeno que intenta editar o mutar contenido de un nanobook privado recibe 404 en lugar de 403, igual que si no existiera. Los textos de error de las rutas de mutación cambian ("No tienes permiso sobre este recurso", "Recurso no encontrado"). `canEdit` de la página de documento consulta ahora el nanobook por render para los usuarios con sesión.

- **Changed:** `nanobooks` registra su política de acceso (dueño y visibilidad) en el módulo `authorization` y `UpdateNanobook`, `DeleteNanobook` y `SetNanobookTheme` autorizan a través de `Authorizer`, antes de cargar el nanobook. Un usuario ajeno que intenta modificar un nanobook privado recibe 404 en lugar de 403, igual que si no existiera, para no revelar que existe; sobre uno público sigue recibiendo 403.

- **Added:** módulo `authorization` (`src/authorization/server`) con el contrato de acceso (`Subject`, `Resource`, `Decision`, `Policy`), el motor `createAuthorizer` y la traducción `accessErrorResponse`. Combina políticas registradas por cada módulo y falla cerrado: concede solo con un `allow` explícito y sin `deny` ni `challenge`, y un fallo técnico nunca concede. Todavía no lo usa ningún módulo.

- **Changed:** se redujo el módulo `documents` por flujos (escritura, lectura, acceso, navegador), sin cambiar la protección:
  - Desaparecen `DocumentAccessPolicy`, `CompositeReferenceResolver`, los DTO REST de re-export y el código muerto.
  - Los controllers de mutación comparten `documentMutationRoute` y los casos de uso publican eventos con `publishAll`.
  - En el navegador, `sameDocument`, la lista de frontmatter protegido, el writer HTTP y el storage quedan sin duplicación.
  - `GitHubReferenceResolver` ya no intenta resolver referencias que no son de GitHub.
  - Las mutaciones de documentos responden 401 antes que 400.
  - Los tests de proceso se sustituyen por una batería reducida de tests de implementación.

- **Fixed:** MCP: `get_document` y `list_documents` ya no devuelven el contenido de documentos protegidos a quien no es dueño del nanobook.

- **Changed:** `documents` expone `readDocument`, que resuelve la protección por sí mismo (`not-found` / `allowed` / `challenge`) y absorbe la composición de `getDocument` + `authorizeDocumentAccess`, que deja de exponerse en `DocumentModule`. La página pública ya no compone la autorización, envía `X-Robots-Tag: noindex, nofollow` en todo acceso a contenido protegido y el desafío muestra el título del documento almacenado, no el del destino de un proxy.

- **Changed:** las mutaciones de documentos (crear, actualizar, borrar, fijar o quitar contraseña) comprueban el permiso de escritura del nanobook dentro del propio módulo, mediante el puerto `WriteAccess`. Ya no se autoriza por el `ownerId` del documento: los documentos sin dueño dejan de quedar bloqueados para su escritor. `CreateDocument` estampa `ownerId` con el actor y `DocumentInput.ownerId` desaparece.

- **Changed:** las instrucciones del servidor MCP aclaran que el documento índice (`index` y cualquier `…/index`) no muestra su cuerpo, solo título, descripción y la lista de sus documentos, y que al crear un nanobook se debe crear siempre además un documento propio con la información. La regla figura también en las descripciones de `create_nanobook`, `list_documents`, `create_document` y `update_document`, y en la guía de bloques.

- **Added:** `create_document` y `update_document` avisan, sin bloquear el guardado, cuando se escribe cuerpo en un documento índice; el aviso se combina con el de bloques inválidos en un mismo mensaje.

- **Fixed:** la autenticación local ahora reconoce `https://localhost:3000` como origen confiable adicional de Better Auth, sin ampliar los orígenes permitidos en producción.

- **Added:** el servidor MCP guía al agente para escribir bloques financieros: `instructions` de servidor y descripción en cada herramienta, `get_markdown_blocks_guide` (reglas y plantillas, con ejemplos verificados contra los esquemas reales) y `validate_markdown_blocks` (línea, bloque, campo y motivo de cada problema, incluidas fences mal nombradas). `create_document` y `update_document` siguen guardando, pero añaden un aviso con los bloques inválidos sin alterar el primer elemento de la respuesta.

- **Changed:** el esquema de `price-chart` exige fechas estrictamente ascendentes; `lightweight-charts` falla al montar con datos desordenados o repetidos.

- La ruta `/n/<libro>/<documento>/preview` exige ahora permiso de escritura, igual que `/edit`. Antes bastaba el permiso de lectura y un lector anónimo de un libro público obtenía `200` con el título y el id interno de un documento protegido, sin pasar por el desafío de contraseña.

- Corregida la vista previa del editor, que quedaba vacía: al retirar las rutas legacy (`da19667`) se eliminó la única inclusión de `PreviewPageController`, y `PreviewPage.astro` dibujaba el contenedor sin el script que lo llena. La página ahora incluye su controlador, igual que `DocumentPage` y el editor. Además, el controlador renderiza el borrador cuando todavía no existe un preview (por ejemplo, al abrir el editor y pasar al preview sin escribir) y reintenta si el borrador cambia mientras se renderiza; sin borrador, la página muestra el contenido guardado que entrega el servidor.

- Añadidos documentos protegidos con contraseña: el propietario marca un documento desde el panel «Protección» del editor y los demás lectores deben resolver un desafío en la misma URL antes de que se renderice (`401` con formulario, `no-store` y `noindex`). La contraseña se guarda como hash scrypt en `document_access` (migración `0016`), el desbloqueo emite una cookie HMAC por documento de 12 h ligada a la versión de la contraseña, los fallos se limitan a 5 por documento e IP cada 15 minutos y el índice y el sidebar muestran solo título y candado. El atributo `secured` lo administra el servidor y `UpdateDocument` lo conserva.

- **Added:** bloques de componentes en Markdown: una fence con el nombre de un componente registrado (`price-chart`, basado en `lightweight-charts` y propiedad de `financial-content`) se valida en servidor y se monta en el navegador mediante un registro cliente con carga diferida, también en la vista previa del editor. `rendering` solo aporta el mecanismo; cada módulo registra sus componentes.

- **Fixed:** los bloques de componentes no se montaban al llegar a una página mediante la navegación del lado del cliente (solo tras una recarga completa): el observador estaba pegado al `<body>`, que Astro sustituye al navegar. Ahora observa `<html>` y reescanea en `astro:page-load`.

- **Changed:** publicación y vista previa obtienen las extensiones Markdown de una única lista (`application/shared/createMarkdownExtensions.ts`).

- **Changed:** `DelegatedMarkdownItRenderer` pasa a llamarse `WorkerMarkdownRenderer` (no usaba `markdown-it`) y se reescribe la documentación de `editor/rendering`.

- **Removed:** `AstroMarkdownRenderer` (sin uso), la sección `markdown` de `astro.config.mjs` (Astro no procesa `.md`) y las dependencias sin importar `markdown-it`, `markdown-it-anchor`, `@shikijs/markdown-it`, `@shikijs/core`, `@shikijs/engine-javascript` y `shiki`; `hast-util-to-string` pasa a `devDependencies`.

- **Added:** tema oficial Companio, inspirado en una interfaz financiera de
  grafito y acentos verdes, disponible como base y tema asignable en Nanobook.

- **Added:** cinco bloques financieros componibles en Markdown para perfil de empresa, métricas, gráficos, noticias y fuentes, con trazabilidad local, presentación accesible y el mismo resultado en vista previa y publicación SSR.

- Corregida la configuración de extensiones Markdown: publicación y vista previa conservan una copia inmutable de la lista recibida, de modo que cambios posteriores del llamador no alteran el HTML ni invalidan la huella de caché.

- Corregida la colisión entre los IDs de fichas financieras y los títulos Markdown; las secciones generadas usan el prefijo `financial:` y conservan sus referencias de accesibilidad.

- **Changed:** publicación y vista previa comparten el pipeline Markdown; la caché de HTML renderizado queda versionada por el núcleo y las extensiones activas.

- El desafío `401` del endpoint MCP anuncia ahora los scopes `nanobooks:read` y `nanobooks:write`. Los clientes que solo piden los scopes del desafío, como Claude, ya reciben en el consentimiento la opción de escritura; antes se autorizaban solo con lectura.

- El servidor OAuth MCP ahora acepta también a Claude (claude.ai) además de Codex: la lista de clientes CIMD permitidos incluye `https://claude.ai/oauth/mcp-oauth-client-metadata` y la pantalla de consentimiento es genérica para cualquier agente. Claude Code (CLI) no está confirmado.

- Reorganizado el código de navegador de `auth`, `profiles`, `theme` y `nanobooks`: la presentación reside en `ui/`, los adaptadores HTTP en `infrastructure/` y las pruebas acompañan a la capa que verifican. El contrato de sesión de autenticación pasó a `auth/shared/`, por lo que el servidor ya no depende de `auth/browser/`.

- Mejorada la navegación autenticada SSR: al renovar una sesión, la respuesta de Better Auth reenvía sus cookies al navegador; las lecturas de nanobooks públicos ya no esperan autenticación y el header se sincroniza en segundo plano. Sidebar, breadcrumbs e índices ahora precargan el documento al pasar el cursor.

- Activada una caché de sesión cifrada de sesenta segundos para las lecturas y navegación SSR. Las mutaciones HTTP fuerzan la consulta autoritativa de Better Auth para aplicar revocaciones de inmediato.

- Corregida la composición SSR de páginas autenticadas: las rutas de nanobooks, documentos y temas reutilizan la sesión ya validada al renderizar el layout, evitando una segunda consulta a Better Auth por página sin cachear sesiones entre peticiones.

- Añadida caché de lectura SSR en Vercel Runtime Cache para nanobooks por slug y documentos fuente versionados por nanobook. Las mutaciones reemplazan o eliminan snapshots de nanobook y los eventos documentales cambian una versión compartida, sin cachear sesiones, autorización, HTML ni resultados de proxy. Las entradas documentales de 2 MB o más vuelven a LibSQL. El middleware ahora publica `app-total` en `Server-Timing` para separar trabajo de aplicación de plataforma/red.

- Añadidas métricas `Server-Timing` en la lectura SSR para separar composición de aplicación, consulta del nanobook, sesión, autorización de ruta, tema, navegación, búsqueda y resolución de proxy documental y publicación. La consulta del nanobook y la lectura de sesión ahora se inician en paralelo.

- Añadida caché de grafos de navegación por nanobook: desarrollo usa memoria y Vercel usa Runtime Cache mediante `getCache`. Las consultas deduplican la construcción en curso y los eventos documentales reconstruyen el grafo antes de atender las siguientes consultas.

- Simplificada la composición de navegación: `NavigationModule` usa directamente las capacidades públicas de `DocumentModule` y se retiraron el adaptador y puerto de traducción sin implementaciones alternativas.

- Retirado el caso de uso sin consumidores para buscar nanobooks por ID; las rutas SSR reutilizan el nanobook y actor ya autorizados, evitando consultas y lecturas de sesión duplicadas. El alta distingue correctamente entre errores de validación, conflictos de slug e infraestructura, y se amplió la cobertura de autorización y listado HTTP.

- Corregido el tipado de `deleteMany`: el helper de borrado acepta la transacción LibSQL real y el manejo de errores ya no referencia una variable limitada al bucle.

- Retiradas de `documents` las capacidades sin consumidores: el hash/versionado público de la entidad, la conversión de rutas legacy, el repositorio en memoria, el cierre no compuesto del renderer, la exposición redundante del bus y el adaptador de errores conservado solo por compatibilidad. El repositorio SQL ya no ofrece mutaciones individuales ni un `clearCache` vacío: actualización y borrado usan exclusivamente sus operaciones atómicas por conjunto. Sus pruebas específicas se eliminaron en lugar de adaptarse.

- Corregida la continuación OAuth desde el formulario de acceso: los flujos de contraseña, registro y GitHub conservan únicamente la consulta firmada de Better Auth, y el navegador sigue el callback de autorización de Codex.

- Las instrucciones OAuth de Better Auth ahora se transforman en redirecciones HTTP para navegaciones del navegador; al volver de GitHub, el flujo reanuda la autorización MCP en vez de aterrizar en la portada.

- Evitado el registro en consola de la identidad y los scopes de actores MCP.

- Documentados el runbook local de Codex MCP, el estado de las migraciones, la composición de autorización documental y la deuda temporal de comprobación de origen.

- Corregida la composición de las mutaciones HTTP de documentos: la sesión se valida antes del permiso de escritura del nanobook y los controladores reciben contratos de capacidad explícitos.

- El endpoint MCP admite también el formato stateless de protocolo anterior, para que clientes como Codex puedan descubrir las herramientas tras completar OAuth sin debilitar la verificación de cada solicitud.

- Desactivada temporalmente la comprobación global de origen de Astro para verificar el intercambio OAuth 2.1 URL-encoded de Codex; Better Auth conserva la validación de cliente, código, PKCE, recurso y scopes.

- La página de consentimiento OAuth ahora reenvía exclusivamente los parámetros cubiertos por la firma de Better Auth, evitando que parámetros añadidos por la navegación invaliden la autorización.

- Corregido el formulario de consentimiento OAuth para enviar JSON a Better Auth y continuar hacia el callback devuelto, en lugar de publicar un formulario URL-encoded incompatible.

- Corregida la allowlist CIMD para aceptar las URLs de metadata estables y por callback que Codex publica en `chatgpt.com`, manteniendo la validación estricta de origen y formato.

- Expuesta la ruta RFC 8414 de metadata del servidor de autorización OAuth bajo `/.well-known/oauth-authorization-server/api/auth`, para que clientes MCP resuelvan el issuer con ruta.

- Expuesta la metadata OAuth del recurso MCP en `/.well-known/oauth-protected-resource/mcp`, permitiendo a clientes descubrir el servidor de autorización.

- Corregido el esquema de Better Auth para incluir `jwks`, requerido por el plugin JWT del servidor MCP.

- Añadido un servidor MCP con OAuth 2.1 para que Codex gestione los nanobooks y documentos del usuario autorizado con scopes de lectura y escritura, PKCE, consentimiento y auditoría de mutaciones.

- Protegidas las mutaciones de documentos por autorización de escritura del nanobook, impidiendo crear, editar o eliminar contenido en colecciones ajenas.
- Alineado el contrato de las mutaciones de documentos con el parámetro `id` de sus rutas, eliminando la conversión interna heredada entre `id` y `slug`.

- Normalizados los enlaces de verificación de correo en Vercel para conservar el token de Better Auth y usar el origen HTTPS de producción.
- Documentado el procedimiento de conexión y migración de Turso para la base SQL de producción.

- Preparado el bundle SSR de Vercel para usar `VERCEL=1`, con rechazo de SQLite local y caché de memoria por defecto en funciones.
- Limitadas las sesiones de Better Auth a 12 horas absolutas, con revalidación del estado en el navegador cada minuto, rate limiting compartido en SQL y migración correspondiente.
- Protegidas las mutaciones autenticadas propias mediante comprobación de origen y respuestas privadas sin caché; documentados los requisitos de despliegue y acceso agéntico.

- Reorganizado el editor de temas en secciones con etiquetas y ayuda contextual, revisión de contraste junto a la paleta, acciones de guardado persistentes y vista previa adaptada al espacio disponible.

- Reemplazados los desplegables de acciones del gestor de nanobooks por acciones visibles; cada formulario aparece en un panel flotante bajo su tarjeta, con botón de cierre, y la selección de tema usa opciones de radio comparables.

- Aplicadas las esquinas suaves y sombras desplazadas a la lectura Markdown y al contenedor principal. Cuaderno también las activa para que sean visibles en nanobooks que ya usan ese tema.

- Establecido Monocromo como tema por defecto de la aplicación, la landing, nuevos nanobooks y nuevos temas personalizados; los temas asignados explícitamente se conservan.

- Añadida vista previa de Monocromo para la landing mediante `/?theme=monocromo`; el acceso normal continúa usando Cuaderno.

- Refinado Monocromo con textura fina de bajo contraste, jerarquía tonal más clara, títulos editoriales y detalles de cubierta de libro usando las opciones de tema existentes.

- Añadido el tema oficial Monocromo; Clásico y Nanobook ahora se presentan como Grafito y Cuaderno, respectivamente. Refinada la paleta clara y oscura de Cuaderno para separar mejor papel, superficies y acento editorial.

- Modernizado el formulario de ingreso con una composición adaptable de dos columnas y una portada editorial de Nanobook, conservando los flujos de registro, autenticación social y acceso al inicio.

- Añadidos los temas oficiales Herbario (tinta verde y textura editorial) y Plano (papel frío, grafito y grilla técnica), disponibles también como bases para temas personalizados.

- Recuperados los fondos graduales y visibles de las listas Markdown anidadas; la navegación cliente vuelve a aplicar el tema al documento activo.

- El contenido renderizado de los documentos Markdown ocupa todo el ancho del panel, incluso con temas que tenían guardada una medida de lectura estrecha.

- Unificadas las tramas del tema como primitivas globales reutilizables con escala y contraste; el editor ya no configura una trama separada para la página. Los temas guardados con `pagePattern` se normalizan a `decoration.pattern` al leerse.
- Renovado el tema oficial Nanobook con una paleta de papel cálido y terracota, títulos serif, superficies limpias y metadatos editoriales; la auditoría conserva los roles de tema existentes y no añade opciones redundantes.
- Modernizado el tema oficial Clásico con una escala neutra de papel y grafito, grilla discreta, estados legibles y superficies técnicas sin tramas ni filas zebra.
- Ampliados los temas con roles de enlace, foco, selección y superficie elevada; el editor advierte sobre contraste insuficiente en ambos modos y previsualiza estados y lectura.
- Añadidos presets de ritmo tipográfico y ancho de lectura, y una escala espacial coordinada por densidad; la prosa mantiene una medida de línea independiente del lienzo.

- Investigados productos y sistemas de diseño con personalización visual y documentadas las prioridades de legibilidad, composición y estados para los próximos tokens de Nanobook.

- Ampliada la personalización de temas con borde sutil, texto sobre acento, colores de estado, fuentes separadas para títulos y código y escala de lectura; el editor previsualiza estos roles y conserva los valores heredados del tema base al guardar.

- Renovadas las tarjetas del IndexList con una zona de cubierta propia, jerarquía tipográfica más clara y distinción entre secciones y documentos; la ruta pública reemplaza el nombre de archivo interno.

- Corregida la llamada HTTP del editor de temas para invocar `fetch` con el contexto global del navegador y evitar `Illegal invocation`.

- Documentado en `src/content/nanobook-project/historial-codex/` el trabajo verificable de Codex en autenticación, perfiles, layout, módulos, documentos, nanobooks, temas y navegación, con referencias y límites de atribución.

- El tema Clásico usa rayas diagonales sutiles como fondo de las tarjetas del IndexList, en ambos modos de color.
- Ajustado el patrón de rayas en las cubiertas: líneas diagonales de 1 px al 6 % de opacidad y capas de sombreado más sutiles.
- Añadido el marcador de bloque `graph` para diagramas de texto con interlineado compacto, preservando saltos y espacios sin alterar el estilo de bloques de código normales.
- Ajustado el contraste de los bloques de código sin lenguaje en ambos modos de color mediante roles semánticos de fondo y texto.
- Completada la adaptación visual al tema en estados de error, controles de formulario, TOC compacto y cubiertas de la landing; colores, radios, tipografía, lomo y elevación ahora usan roles semánticos.
- Alineados los componentes internos del nanobook con la identidad editorial de la landing: cubiertas con lomo, tramas diagonales, marcas de esquina configurables y sombras semánticas. Los temas personalizados ahora pueden controlar por separado la trama de componentes y la del fondo de página; los valores antiguos conservan su comportamiento.
- Separada la textura diagonal sutil (6 % de opacidad) de las rayas diagonales marcadas en los patrones del tema; los temas guardados con `hatch` conservan la textura sutil.
- Corregido el contraste del texto en la acción «Nuevo en esta sección» dentro del contenido de documentos.
- Separada la navegación global de la estructura interna de cada nanobook: el header enlaza a la portada, exploración, espacio de trabajo y cuenta; el breadcrumb y sidebar identifican el libro actual. Las acciones Editar y Nuevo se ubican junto al documento o índice y se muestran según el permiso de escritura.

- Retirado el modo de color `system`: la preferencia admitida queda limitada a `light` y `dark`, las entradas antiguas o inválidas se normalizan a `light` y el botón del header alterna de forma determinista entre ambos modos. También se eliminaron roles CSS sin consumidores del contrato visual.

- Eliminado `createNanobookCapabilities`: navegación y publicación se componen una vez en `Application` y comparten un `InMemoryEventBus` obligatorio con documentos. Los eventos refrescan navegación e invalidan páginas por ID global; las consultas reciben el nanobook explícitamente.
- Añadido el módulo transversal de temas: catálogo oficial, temas personalizados persistidos, editor reutilizable y asignación por nanobook. Cada página SSR resuelve el tema efectivo de su nanobook y la navegación con `ClientRouter` reaplica sus variables semánticas.
- Mejorado el editor de temas personalizados: permite crear y actualizar temas, editar paletas claras y oscuras, elegir tipografía, radio, densidad y decoración, y previsualizar el resultado en ambos modos de color.
- Documentadas las opciones para que `theme` sea propietario del contrato semántico, la compilación CSS y la instalación de estilos.
- Refactorizada la instalación de temas para usar una única hoja `style[data-nanobook-theme]` compilada por `ThemeModule`; se eliminaron los estilos oficiales CSS paralelos y el `style` inline del elemento `html`. La navegación actualiza la misma hoja y navegación, Markdown y decoraciones consumen roles semánticos derivados.

- El cierre de sesión carga la portada pública mediante una navegación completa y una URL nueva, evitando redirecciones antiguas cacheadas para `/` y descartando el estado cliente de la sesión anterior.

- Reubicado el controlador de cierre de sesión y sus pruebas en `profiles/browser`; la operación de autenticación permanece en `auth/browser`.

- Restaurado el enlace del botón «Cerrar sesión» con la operación de autenticación, incluyendo navegación con ClientRouter, bloqueo de clics duplicados y aviso de error con posibilidad de reintento.

- Añadida la landing pública en `/`: presentación del proyecto, accesos de registro e inicio de sesión y catálogo de nanobooks públicos listos para lectura, con diseño adaptable y estados de catálogo vacío o no disponible.
- El acceso principal cambia a «Mis nanobooks» con sesión iniciada; `/login?mode=signup` abre directamente el registro. La landing evita caché compartida y el catálogo solo entrega nombre y slug, sin datos de propietario ni configuración.

- Añadidas edición de nombre, slug y visibilidad y eliminación definitiva desde `/nanobooks`, con autorización de propietario, confirmación por nombre y endpoints `PATCH`/`DELETE /api/nanobooks/:nanobookId`.
- El borrado de nanobooks elimina revisiones, eventos outbox y documentos en una transacción; un fallo revierte toda la operación y no afecta otras colecciones. La edición preserva la versión de contenido y el estado de inicialización.

- Corregido el formulario de creación de nanobooks con `ClientRouter`: el controlador se vuelve a enlazar en cada `astro:page-load`, usa JavaScript válido en el script inline, evita la recarga nativa y muestra errores de red o de API.
- Reubicada la exposición de controladores y capacidades concretas en `NanobookModule`; las rutas ya no importan controladores desde `Application` ni el barrel exporta sus implementaciones.
- Retiradas del barrel de `NanobookModule` las exportaciones públicas de repositorios y del puerto `NanobookRepository`; permanecen privadas dentro de la composición y sus pruebas.
- Corregida la pantalla de listado de nanobooks para invocar `ListNanobooks.execute` después de encapsular el repositorio en capacidades de aplicación.
- Encapsulada la resolución de nanobooks en las capacidades de aplicación `GetNanobookById` y `GetNanobookBySlug`; `NanobookModule` ya no expone el repositorio ni métodos de consulta directos.
- Convertido `DocumentModule` en una capacidad compartida y sin estado de nanobook: sus casos de uso, resolutores y repositorios reciben explícitamente el `nanobookId`; `NanobookModule` compone una sola instancia documental y no conserva asociaciones por colección.
- Integrado en `CreateNanobook` el alta del nanobook con su documento raíz, estado de preparación y reanudación idempotente; se probó con `InMemoryNanobookRepository` y Drizzle persiste el estado mediante la migración `0008_grey_kitty_pryde`.
- Corregida la reutilización de rutas de documentos y carpetas eliminados: la migración `0007_live_document_paths` limita los índices únicos a registros activos (`deleted_at IS NULL`) y conserva el historial del borrado lógico.
- Restaurado el controlador del formulario de nuevos documentos: intercepta el envío para crear mediante la API y redirige al editor dentro del nanobook actual, sin reenviar los campos como parámetros de la URL.
- Restaurada la inclusión de `EditorController` en `DocumentEditor`: el editor vuelve a cargar CodeMirror, inicializar el contenido del documento y conectar los controles de edición.
- Corregidas las rutas generadas por `NavigationModule`: breadcrumbs, sidebar e índices usan la ruta canónica `/n/{nanobookSlug}/...` y dejan de enlazar con las páginas legacy.
- Adelgazado `DrizzleContentRepository`: centralizado el alcance por `nanobookId`, unificado el listado, reutilizada la serialización de metadatos del dominio y eliminado un prechequeo redundante en actualizaciones con revisión.
- Retirados `GitHubRepository` y `FileSystemRepository`, junto con sus adaptadores de escritura/lectura y configuración de fuente; la persistencia activa de documentos queda en SQL por nanobook.
- Movida la composición de navegación y publicación a `Application.createNanobookCapabilities()`: cada solicitud construye sus capacidades con `nanobookId` explícito y se eliminaron el mapa por tenant, el bus acotado y el ciclo de cierre de `NanobookModule`.
- Simplificado el alta de nanobooks: `CreateNanobook` crea el nanobook, asegura el documento raíz y actualiza `setupStatus`; `Application` ya no coordina pasos entre módulos y un fallo del documento deja el nanobook disponible para un reintento posterior.
- Ajustado el cableado de módulos: `DocumentModule` instancia directamente `DrizzleContentRepository` y sus capacidades desde su propio compositor; cada operación recibe el `nanobookId` explícito y ningún compositor fija ese valor en la instancia.
- Reubicado `RouteProtector` como capacidad server compartida; `Application` la obtiene de autenticación y la inyecta en perfiles, documentos y nanobooks sin exponer el origen de la implementación a esos módulos.
- Reubicada la composición de `NanobookModule` en `src/nanobooks/server/index.ts`, alineándola con el patrón de módulos server que exponen su composición desde `index.ts`.
- La composición server se adelgazó: `Application` coordina autenticación, perfiles y `NanobookModule`, y además crea bajo demanda las capacidades de presentación; `NanobookModule` concentra repositorio, controladores y documentos sin conservar estado por nanobook.
- Eliminado el puente `nanobook_alias`: las rutas canónicas se resuelven por `nanobook.slug` y las rutas legacy responden `410`; la migración de esquema `0006` elimina la tabla.
- Retirado todo el tooling de migración de contenido: producción comienza con una base SQL nueva y el contenido local queda fuera del runtime; se conservan únicamente las migraciones Drizzle de esquema.
- La navegación dejó de interpretar `metadata.nanobook` como frontera implícita; breadcrumbs, sidebar y padre usan únicamente la raíz explícita del contexto del nanobook.
- Vitest usa el pool de threads por defecto para evitar el fallo `EPERM` del pool de procesos al renombrar temporales SSR en Windows.
- El plan y el runbook registran el estado real del preflight local y separan las tareas de código completadas de la ejecución productiva pendiente.
- Producción queda configurada para iniciar directamente con SQL: se retiraron el flag de transición, el webhook de sincronización GitHub, el benchmark comparativo y las rutas mutantes legacy.
- Actualizado el flujo de pruebas y composición del formulario de autenticación para que `auth/browser` tenga un controlador TypeScript ejecutable y testeable.
- Añadidos el benchmark de lecturas SQL/GitHub y el runbook operativo para preparar, verificar, activar y revertir el corte SQL; retirados los comandos de contenido que apuntaban a un script inexistente.
- Corregida la migración para conservar `date`, `createdAt` y `updatedAt` históricos, evitando hashes variables durante la verificación.
- Mejorado el diagnóstico cuando la tabla `nanobook_alias` aún no tiene aplicada su migración; ahora se indica ejecutar `npm run database:migrate`.
- Cerrada la frontera de mutaciones de documentos: los DTO, el editor y el mapper HTTP ya no aceptan ni reenvían `metadata.nanobook`, `ownerId` u otros campos desconocidos; la marca histórica solo se conserva al leer/importar contenido legado.
- Cerrada temporalmente la configuración de nanobooks en un contrato vacío y validado: los manifiestos y la API rechazan proveedores, credenciales y campos arbitrarios hasta que exista una capacidad editorial explícita.
- La creación de nanobooks inicializa la colección, su raíz `index` y la revisión documental inicial, y registra el estado de preparación de la colección.
- La API de creación ya no acepta IDs de nanobook enviados por el cliente; la identidad se genera en el servidor.
- Con `NANOBOOK_SQL_CUTOVER=true`, la composición global usa un repositorio de memoria inerte y el webhook de contenido de GitHub responde `410`, evitando acceso accidental al proveedor legacy.
- La API pública de creación tampoco transporta configuraciones del cliente; los settings quedan reservados a manifiestos internos validados por el dominio.
- La persistencia SQL ya no serializa `metadata.nanobook` ni lo usa para calcular versiones; el marcador histórico queda fuera del modelo activo.

- Implementado el primer corte de persistencia SQL para nanobooks y documentos: conexión/migraciones Drizzle compartidas, repositorios acotados por `nanobookId` y revisiones optimistas por documento.
- Añadido `NanobookContext` para aislar repositorio, navegación, eventos y caché por colección. Las rutas canónicas `/n/<slug>/...` validan visibilidad y propietario antes de resolver documentos; las respuestas de edición transportan la revisión esperada y los conflictos devuelven `409`.
- Añadidos el validador de manifiestos y los comandos `content:import-sql`/`content:verify-sql`. La importación parte de un snapshot filesystem, exige clasificar las fronteras históricas y ofrece un informe JSON antes de aplicar cambios.
- Añadida la creación autenticada de nanobooks en `POST /api/nanobooks`, con slug único, visibilidad y configuración inicial persistidas junto al propietario Better Auth.
- Eliminados `contentVersion`, `content_outbox` y su dispatcher al no existir un consumidor ni una invariancia de dominio que justificara versionar globalmente el contenido del nanobook.
- Eliminados `document_revision` y los snapshots históricos sin consumidor; la revisión actual del documento queda exclusivamente como token de concurrencia optimista y las operaciones individuales ya no abren transacciones explícitas.
- El editor SSR pasa `nanobookId` al writer y selecciona el endpoint `/api/nanobooks/:id/documents/:documentId`, evitando que las mutaciones de una colección terminen en el API heredado.
- Los errores `409` del editor conservan la revisión esperada y actual y muestran un mensaje de conflicto sin descartar el contenido staged local.
- La importación SQL agrupa por destino la creación del nanobook, documentos y revisiones; la verificación compara hashes y detecta documentos inesperados.
- La migración registra alias de las rutas históricas y las rutas legacy pueden redirigir al nanobook canónico conservando autorización.
- Añadido listado autenticado `GET /api/nanobooks` y la pantalla `/nanobooks` para crear y abrir las colecciones gestionadas por la instancia.
- Las mutaciones SQL de documentos actualizan atómicamente la revisión expuesta al editor.
- Añadido el interruptor reversible `NANOBOOK_SQL_CUTOVER=true`: las rutas legacy sin alias responden `410` y su API mutante queda bloqueado durante el corte.
- El borrado de subárboles SQL se ejecuta en una única transacción, con revisiones y eventos outbox para todos sus documentos.
- El renombrado SQL de directorios y sus descendientes también se aplica en una única transacción, evitando árboles parcialmente movidos.

- Documentada la propuesta y el plan de migración a persistencia SQL compartida para usuarios y documentos: nanobooks independientes con árbol y configuración propios, sin anidamiento; clasificación explícita de fronteras históricas, alias de URLs, aislamiento, revisiones e importación verificable.

- Trasladada la presentación de `auth`, `documents`, `navigation` y `profiles` desde `server/ui` a `browser/ui`, conservando el frontmatter SSR de Astro y actualizando sus consumidores. Los módulos de servidor quedan organizados por dominio, aplicación e infraestructura con `index.ts`; la prueba de composición de navegación reside en su capa de aplicación.

- Reorganizado `src/` por módulo y después por entorno (`<módulo>/browser` y `<módulo>/server`). La composición global reside en `application`, los tipos de Astro en `src/env.d.ts`, y se actualizaron imports, mocks, consumidores y esquemas de Drizzle.

- Las mutaciones de documentos ahora viven bajo `/api/me/documents/:id`; la sesión determina al propietario. Los webhooks administrativos de documentos conservan sus rutas fuera de `/me`.
- Un índice de contenido puede declarar `nanobook: true` para delimitar una navegación contextual: breadcrumbs, sidebar e índice comienzan en ese directorio, sin mostrar sus ancestros externos. La marca solo es válida en documentos índice.
- Añadidos módulos de perfiles separados por entorno: `src/server/profiles` expone dominio, casos de uso, persistencia Drizzle y rutas privadas/públicas; `src/browser/profiles` contiene el cliente HTTP tipado y el formulario de perfil. Los perfiles usan usernames normalizados, únicos e inmutables vinculados a Better Auth.
- Retirado el módulo legado `src/server/users`, sus rutas `/api/users` y su composición en `Application`, sin migrar datos de usuario.
- La aplicación de navegador ahora compone `AuthModule` y `EditionModule` mediante `src/browser/Application.ts` y `getApp()`, eliminando los singletones directos de los consumidores cliente.
- Reorganizado el código fuente por entorno: los módulos de navegador residen bajo `src/browser/`, los de servidor bajo `src/server/`, y las rutas y pruebas consumen las nuevas ubicaciones.
- Añadida una prueba de la ruta comodín de Better Auth para comprobar que expone el controlador compuesto por el módulo de servidor.
- Los documentos ahora conservan `ownerId`, la identidad estable de Better Auth de su propietario. Las altas asignan el actor autenticado en servidor, y actualización, renombramiento y borrado —incluidos subárboles— rechazan con `403` a quien no sea propietario. El contenido existente fue asignado a `carlosmgs111@outlook.com` mediante una migración explícita.
- Las acciones mutantes de la interfaz de documentos (`Nuevo`, `Editar`, `Guardar`, `Eliminar`, `Renombrar` y crear) solo se muestran tras resolver una sesión autenticada; la lectura pública sigue disponible.
- Corregidas las mutaciones de edición para usar `/api/documents/<id>`, evitando que `/api/<id>` sea resuelta por la ruta pública capturadora y asegurando que alcancen el decorador de autenticación.
- La sesión de navegador se conserva durante las navegaciones con `ClientRouter`: las consultas concurrentes a Better Auth se unifican y los flujos de ingreso, registro y cierre actualizan el estado en memoria. El servidor sigue verificando la cookie en cada ruta protegida.
- Reorganizado el entorno de servidor de `auth` bajo `src/auth/server/infrastructure`; su compositor crea un único `authModule` con Better Auth y sus adaptadores. Añadida la capacidad `authModule.protect()` para decorar rutas HTTP, resolver la sesión mediante Better Auth y detener con `401` las solicitudes no autenticadas. Las capacidades HTTP mutantes de documentos (`POST`, `PATCH` y `DELETE`) ya se exponen a través de ese decorador.
- El Header muestra el nombre de la persona autenticada como botón negro hacia `/profile`; `/login` y `/profile` incluyen botones negros para volver al inicio, y el perfil incorpora un cierre de sesión confirmado de forma nativa y respaldado por Better Auth.
- Unificados los inicios de sesión por correo y GitHub bajo la cookie de Better Auth; Header consulta la sesión actual mediante `GET /api/auth/get-session` y ya no se guardan tokens de autenticación en `localStorage`.
- Añadida la ruta `/login` con `AuthForm`, una interfaz única de autenticación que alterna entre ingreso y registro integrada con Better Auth; el enlace global ahora dirige a esta página.
- Añadido `HttpAuthApi` en la frontera de navegador para iniciar sesión y registrar usuarios contra los endpoints de Better Auth.
- Añadido `AuthFormController`, que recibe sus capacidades por constructor y monta la interacción del formulario de autenticación.
- Refactorizada la política de visibilidad por modo como capacidad interna de `AuthFormController`.
- Añadida la capacidad global `Toast`, compuesta por `ToastHost` y `BrowserToastNotifier`, para publicar notificaciones desde cualquier módulo.
- Inyectada la capacidad `ToastNotifier` en `AuthFormController`, con el contrato declarado junto a su implementación de navegador.
- Declarado el markup de cada toast dentro de `ToastHost`, asegurando que sus estilos de Astro se apliquen correctamente.
- Reubicado el esquema de Drizzle de autenticación dentro del módulo `auth` y mantenido el cliente de base de datos como infraestructura compartida.
- Añadido el inicio de sesión con GitHub OAuth, activable con `GITHUB_OAUTH_CLIENT_ID` y `GITHUB_OAUTH_CLIENT_SECRET`, sin sustituir el acceso por correo y contraseña.
- Añadida la verificación de correo con Better Auth y Resend: los registros con contraseña requieren confirmar el enlace enviado antes de crear una sesión; la nueva ruta `/verify-email` guía al usuario mientras espera la confirmación.
- Reorganizados los adaptadores del módulo `user` bajo `infraestructure/inbound/http` y `infraestructure/outbound`, separando transporte HTTP entrante, cliente HTTP saliente y repositorio.
- Añadida la página dedicada `/profile` con formulario accesible, estados de carga/guardado/error, reintento y enlace global `Perfil`; consume `HttpUserApi` y requiere `Astro.locals.currentUserId`.
- Añadido el adaptador de salida `HttpUserApi` para el frontend, con operaciones tipadas de creación, consulta, actualización y eliminación de usuarios, serialización segura y errores HTTP normalizados.
- Añadidos adaptadores de entrada REST para los casos de uso de `user`, con rutas `POST/GET /api/users` y `GET/PATCH/DELETE /api/users/:id`, validación de payloads y mapeo de errores HTTP.
- Añadido el módulo `user` con identidad estable `UserId`, gestión de perfiles, casos de uso CRUD, repositorio en memoria reemplazable e integración con `Application`.
- Separada la auditoría temporal en `createdAt` y `updatedAt`; la identidad, el autor y `createdAt` quedan protegidos durante las actualizaciones, y los payloads de edición ya no aceptan campos controlados por el servidor.
- Ocultos en el editor los campos de identidad y auditoría (`id`, `author`, `createdAt` y `updatedAt`), que además se ignoran si se introducen manualmente en el frontmatter.
- Eliminadas las referencias al atributo temporal legado `date`; el frontmatter y los contratos usan exclusivamente `createdAt` y `updatedAt`.
- El borrado de directorios ahora informa explícitamente las eliminaciones parciales y publica eventos solo para documentos confirmados como eliminados.
- Corregida la sincronización del editor para que `title`, `description`, `position` y `ref` editados en el frontmatter también actualicen los campos del documento staged enviados al backend.
- El repath de directorios ahora mueve también todos sus documentos descendientes en filesystem, GitHub y memoria, conservando sus identidades estables.
- El adaptador filesystem ahora elimina directorios padres vacíos después de un repath, sin borrar carpetas que aún contienen documentos.
- Añadida la acción de renombramiento desde el editor, conservando la identidad estable y redirigiendo a la nueva ruta pública.
- El webhook de GitHub ahora refresca el catálogo remoto y reconstruye la navegación antes de invalidar las páginas afectadas.
- Corregido el borrado de documentos con nombre coincidente con un directorio: solo los documentos índice eliminan descendientes.
- Corregido el adaptador GitHub para borrar usando la ruta correcta e invalidar la caché local y Redis del árbol tras crear o borrar documentos.
- Añadido soporte de repath en las actualizaciones: valida colisiones, mueve el archivo y conserva la identidad estable en filesystem, memoria y GitHub.
- Añadido el borrado de documentos desde el editor, con confirmación explícita y borrado recursivo del contenido de los directorios.
- Corregida la reconstrucción del árbol de navegación después de eliminar documentos o directorios.
- Corregido el uso de HTML cacheado al volver al índice después de una eliminación; las páginas de documentos ahora se sirven con `no-store`.
- `DocumentPath` ahora conserva explícitamente la ruta interna (`new-dir/index`) y expone por separado su ruta pública (`new-dir`), preparando la migración por capas sin cambiar aún el comportamiento de los consumidores existentes.
- `Document` y los repositorios ahora conservan rutas internas de índice (`new-dir/index`); `navigation` y las páginas públicas usan explícitamente la ruta pública derivada, y `UpdateDocument` dejó de reconstruir `/index` desde `metadata.index`.
- `Document.isIndex()` pasa a derivar el tipo de documento desde la ruta interna; creación, navegación, proxies y repositorios ya no usan `metadata.index` como fuente de verdad.
- `DocumentMetadata` y los contratos HTTP ya no exponen `index`; la serialización nueva tampoco lo persiste, y la creación resuelve padres de directorio mediante su ruta interna `/index`.
- Navegación, renderizado, webhook y repositorios usan explícitamente `getPublicValue()` para rutas públicas; el adaptador filesystem dejó de recibir el indicador histórico `isIndex` y ahora deriva el archivo desde la ruta interna.
- Migrados los frontmatters de `src/content` para eliminar `index`; la presencia de `/index` en la ruta interna es ahora la única señal de documento índice, y la documentación arquitectónica fue ajustada a esta regla.
- Corregido `Application.renderPage()` para desenvolver correctamente el `Result` de `DocumentPath.create()` antes de usar la ruta pública.
- Corregida la actualización de documentos índice para conservar la forma canónica de su ruta (`new-dir/index`) durante la validación sin cambiar su ruta pública (`new-dir`) ni su ID estable.
- Corregida la invalidación del webhook de GitHub para resolver rutas públicas a IDs estables y evitar usar rutas como identidad; los documentos nuevos invalidan su padre conocido mientras se incorporan al grafo.
- Renombrado `Entry.parentId` a `parentPath` y los contratos de `listChildren` para distinguir explícitamente ubicación de identidad.
- Cambiada la API de documentos para usar el `id` estable como parámetro dinámico (`/api/<id>`), separándolo del `path` usado por las rutas de navegación y eliminando la dependencia de `/api/documents`.

### Added
- Los flujos de creación y actualización separan el `id` estable del `path`: las operaciones de edición buscan siempre por `id` y reciben la ruta en el cuerpo.
- `DocumentId` queda reservado para identidades estables y opacas; la lógica de rutas, índices y referencias relativas se concentra en `DocumentPath`.
- Navegación, repositorios y resolutores usan explícitamente `path` para localizar documentos y `documentId` para identidad, eventos y dependencias.
- La creación de documentos propaga eventos con la identidad estable del documento creado y de su padre.
- `getByPath()` pasa a ser una operación obligatoria del repositorio; creación, actualización y referencias ya no usan `getById()` como fallback para localizar rutas.
- Las referencias internas separan la ruta de los fragmentos (`#ancla`) y consultas antes de construir dependencias, conservando la navegación con anclas.
- La migración de identidades también reemplaza automáticamente IDs persistidos con prefijo `legacy:` y mantiene los UUID ya existentes.
- El dominio ya no acepta identidades `legacy:<path>`; ese formato queda restringido al script de migración.
- El repositorio GitHub lee el contenido mediante Git Blobs usando el `sha` del árbol, evitando depender del endpoint Contents para repositorios configurados con acceso Git Data.
- La carga pública normaliza la ruta recibida desde la URL antes de consultar el repositorio, incluyendo rutas `.../index` y extensiones `.md`.
- Separación inicial en el dominio de documentos entre identidad estable (`documentId`), ubicación mutable (`path`) y versión del estado (`version`), documentada en `src/content/nanobook-project/arquitectura/identidad-ruta-version-documento.md`.
- Nuevo value object `DocumentPath` para normalizar rutas, detectar índices y resolver referencias sin usar la identidad de la entidad.
- El storage de edición ahora usa claves por `documentId` para staged, preview y confirmed; los renders concurrentes se coordinan por `documentId` y `version`.
- Los repositorios de contenido distinguen `getById()` (identidad estable) de `getByPath()` (ubicación pública), manteniendo compatibilidad temporal para documentos legacy.
- El grafo de navegación y sus aristas (`parent-child`, `sibling-order`, `proxy-target`, `internal-link`) ahora se indexan por `documentId`; los enlaces y breadcrumbs continúan usando `path` para las URLs.
- La caché de páginas publicadas y los eventos de creación/actualización usan la identidad estable del documento.
- Añadido `content:migrate-ids` para asignar y validar identidades persistidas en el frontmatter sin reserializar el contenido.
- La página pública reemplaza su cuerpo por el HTML renderizado por `edition`
  cuando este coincide con la versión confirmada tras guardar, sin consultar el
  backend.
- Documentada la decisión en
  `src/content/nanobook-project/arquitectura/renderizado-local-confirmado-edition.md`.
- `worker-entry2.ts` renderiza las vistas previas de edición con
  `UnifiedMarkdownRenderer` dentro de un Web Worker, preservando el contrato
  `PreviewRenderer` y evitando bloquear el hilo principal.
- Migración del módulo `edition` a arquitectura hexagonal con DDD, replicando el patrón de los demás módulos:
  - `src/edition/domain/`: modelos (`StagedDocument`, `RenderedPreview`), puertos (`DocumentStorage`, `PreviewRenderer`, `PageWarmingService`, `DocumentContentParser`), servicios de dominio puros (`DocumentFlow`, `RenderConfirmation`) y errores tipados (`EditionStorageError`, `EditionRenderError`, `InvalidDocumentContentError`).
  - `src/edition/application/`: casos de uso primitivos (`BuildStagedDocument`, `StageDocument`, `LoadStagedDocument`, `ClearEditionStorage`, `RenderPreview`, `ConfirmRenderedPreview`, `WarmDocumentPage`, `MarkDocumentSaved`) y casos de uso de flujo (`InitializeEditor`, `GetEditorInitialContent`, `SaveDocument`, `HandleEditorChange`, `PrepareEditorNavigation`) con tests unitarios en `src/edition/application/test/`.
  - `src/edition/infraestructure/`: adaptadores concretos (`SessionStorageDocumentStorage`, `WorkerPreviewRenderer`, `FetchPageWarmingService`, `YamlDocumentContentParser`).
  - `src/edition/index.ts`: `EditionModule` como composition root del módulo, exponiendo casos de uso, adaptadores, utilidades de dominio (`isInsideDocumentFlow`), el servicio de flujo `EditorFlow` y el singleton `edition`.

### Added
- Estado de guardado confirmado en el flujo de edición:
  - `src/edition/client/stage-document.ts` expone `markStagedDocumentAsSaved()`, `getStagedDocumentSavedAt()` e `isStagedDocumentSaved()`.
  - `src/edition/client/document-flow.ts`: utilidad compartida `isInsideDocumentFlow()` que incluye la página pública del documento.
  - `src/pages/[...slug]/index.astro` reemplaza el cuerpo renderizado por servidor con la versión guardada en memoria cuando existe un guardado confirmado para el mismo documento, evitando mostrar contenido cacheado antiguo tras editar en producción.
- Indicador visual "Versión guardada en memoria" en el cuerpo del documento cuando se muestra la versión staged.
- Errores de infraestructura tipados por módulo:
  - `src/shared/errors.ts`: `InfrastructureError`.
  - `src/shared/bus/errors.ts`: `EventBusError`.
  - `src/document/infraestructure/errors.ts`: `DocumentRepositoryError`, `DocumentStorageError`, `DocumentParseError`, `DocumentNotificationError`.
  - `src/publishing/infraestructure/errors.ts`: `PageCacheError`, `PageRenderError`.
- `InvalidDocumentError` en `src/document/domain/errors.ts` para errores de construcción de `Document`.
- Tests unitarios para `CreateDocument` y `UpdateDocument` usando `InMemoryRepository` y mocks de `EventBus`/`DocumentChangeNotifier`.

### Changed
- El frontmatter de los documentos usa `ref` para las referencias proxy; se
  migraron los documentos existentes y la plantilla de serialización dejó de
  generar `proxyTargetId`.
- La entidad `Document`, el contrato `Entry` y el grafo de navegación usan
  `ref`/`getReference()` en lugar de `proxyTargetId`/`getProxyTargetId()`.
- El grafo de navegación se reconstruye automáticamente después de eventos
  `DocumentCreated` y `DocumentUpdated`, manteniendo actualizado el sidebar,
  breadcrumbs, relaciones padre/hijo, orden y metadatos sin reiniciar el
  proceso.
- `GitHubRepository` normaliza su configuración en un único objeto, comparte la
  lógica de búsqueda y escritura entre operaciones CRUD y elimina duplicación
  en el acceso a GitHub sin alterar el contrato de `ContentRepository`.
- `GitHubRepository.update()` actualiza la entrada afectada de la caché de
  documentos después de que GitHub confirma el `PUT`, conservando el parser y
  el TTL existente en vez de invalidar todo el catálogo.
- Los eventos de dominio ahora exponen una clave estática tipada y usan
  `documentId`; los buses aceptan la clase del evento al suscribirse y devuelven
  una función de cancelación. `PublishingModule` conserva dichas cancelaciones
  para liberar sus handlers.
- `DocumentEditor.astro`, `PreviewPage.astro` y `src/pages/[...slug]/index.astro` usan directamente `edition` desde `src/edition/index.ts`, eliminando la dependencia de la fachada `src/edition/client/`.
- Helpers de API de documentos (`createDocument`, `updateDocument`) movidos desde `src/edition/client/` a `src/document/client/api/`.
- `code-mirror-editor.ts` movido desde `src/edition/client/` a `src/edition/ui/components/DocumentEditor/code-mirror-editor.ts`.
- `DocumentEditor.astro` delega la orquestación del flujo de edición en casos de uso de alto nivel (`InitializeEditor`, `GetEditorInitialContent`, `SaveDocument`, `HandleEditorChange`, `PrepareEditorNavigation`), eliminando wrappers locales y código redundante.
- `DocumentEditor.astro` marca el borrador como guardado tras un `PATCH` exitoso, vuelve a renderizarlo y ya no borra `sessionStorage` al navegar a la página pública del mismo documento.
- `DocumentEditor.astro` limpia el timestamp de guardado confirmado cuando el usuario escribe cambios no guardados, de modo que la página pública solo muestre la versión en memoria tras un guardado explícito.
- `PreviewPage.astro` usa `isInsideDocumentFlow()` para mantener el borrador al navegar entre `/{id}`, `/{id}/edit` y `/{id}/preview`.
- `RenderPreview` ahora recibe solo el `documentId` y carga el `SerializedEntry` desde `DocumentStorage`, eliminando la necesidad de que los callers construyan o pasen el documento completo; el control del flag de render concurrente se delega a un pipeline interno que devuelve `Result` en todos los caminos.
- `DocumentStorage` se adelgaza: se elimina `getRawDocumentContent`, se fusionan `renderedDocument`/`renderedSource` en un único `CachedPreview`, y el control de render concurrente pasa de `pendingDocument` en storage a un flag en memoria dentro de `RenderPreview`.
- Se elimina el concepto muerto de `savedAt` (`loadSavedAt`, `markSavedAt`, `clearSavedAt`), `EditionState`, `confirmRenderedPreview` e `isInsideDocumentFlow` del módulo `edition`.
- `src/shared/github/api.ts`: `fetchFileContent` ahora usa el endpoint autenticado de contenidos de la API de GitHub cuando se proporciona `GITHUB_TOKEN`, permitiendo leer repositorios privados; sin token sigue usando `raw.githubusercontent.com` para repositorios públicos.
- `Result` en `src/shared/utils/result.ts` ahora expone solo la API estática `Result.ok()` / `Result.fail()`; se eliminaron los helpers comentados `ok()` / `err()`.
- `ContentRepository` devuelve `Result` en todos sus métodos (`list`, `get`, `getBySlug`, `listChildren`, `create`, `update`); las implementaciones `FileSystemRepository`, `GitHubRepository` e `InMemoryRepository` capturan excepciones de infraestructura y las traducen a errores tipados.
- `DocumentChangeNotifier` devuelve `Result<DocumentNotificationError, void>`.
- `EventBus.publish` y `EventHandler.handle` devuelven `Result<EventBusError, void>`; `InMemoryEventBus` combina los resultados de los handlers.
- `RenderedPageCache.invalidate` y `PagePublisher.invalidate` devuelven `Result<PageCacheError, void>`.
- `CreateDocument` y `UpdateDocument` ya no envuelven la lógica en `try/catch` defensivo; reciben `Result` de infraestructura, verifican `isSuccess` y propagan el error.
- Controladores `CreateDocumentController` y `UpdateDocumentController` usan `result.isSuccess` y `result.getValue()`; `handleServiceError` mapea errores de dominio e infraestructura a códigos HTTP.
- `Application.ts` adapta el `DocumentChangeNotifier` para capturar errores de `PagePublisher.invalidate` y devolver `Result`.

### Removed
- Eliminada la fachada `src/edition/client/` y sus tests asociados; la funcionalidad equivalente ahora reside en `src/edition/application/`, `src/edition/domain/` y en los propios componentes Astro.

### Fixed
- La edición de proxies ahora carga el documento fuente y permite modificar
  únicamente su frontmatter; el cuerpo referenciado no se carga ni se puede
  sobrescribir al guardar.
- Los documentos proxy ya no muestran el editor ni cargan el contenido
  referenciado en la ruta de edición; ahora muestran una explicación de solo
  lectura y ocultan el acceso “Editar” desde la vista pública.
- Las páginas proxy conservan el contenido SSR resuelto y ya no son sustituidas
  por previews almacenadas en el navegador durante la carga.
- La página pública ya no reemplaza el contenido SSR de un proxy con una
  preview confirmada de `sessionStorage` cuya referencia `ref` no coincide.
- El editor descarta una copia staged antigua cuando coincide con la última
  versión confirmada y el documento actual ya tiene un `ref` distinto,
  evitando restaurar referencias proxy como `null`.
- Los documentos proxy conservan su campo `ref` después de resolverse, evitando
  que el editor lo pierda y lo vuelva a guardar como `null`.
- Corregido el enlace del header del sidebar: `ParentEntry` ahora conserva la
  identidad estable en `id` y la ruta pública en `path`, evitando generar URLs
  `/undefined/` al navegar hacia índices de carpetas.
- El worker de `edition` resuelve las dependencias de Markdown con la condición
  `worker`, evitando que `remark-parse` cargue un decodificador que requiere
  `document` y bloqueaba el renderizado y guardado en el navegador.
- `DocumentEditor.astro` vuelve a inicializar el editor al navegar desde la vista preview con `ClientRouter`: destruye la instancia de CodeMirror en `astro:before-swap`, busca el contenedor actual en `astro:page-load` y elimina el guarda `if (view) return` que impedía recrear el editor en el nuevo DOM.
- `OnDocumentCreatedHandler` y `OnDocumentUpdatedHandler` importaban `err`/`ok` inexistentes; ahora usan `Result.ok()` / `Result.fail()`.
- `GitHubRepository.create()` ya no oculta cualquier error bajo `DocumentAlreadyExistsError`; distingue errores de dominio de fallos de infraestructura.
- `DocumentStorage` recibe el `documentId` explícito en los métodos `save*`; el
  adaptador `SessionStorageDocumentStorage` ya no reconstruye la clave a partir
  del `id` del documento. `SaveDocument` y `RenderPreview` usan consistentemente
  `documentId`, evitando que la preview quede almacenada bajo una clave
  diferente a la que usa `GetRenderedDocument`.
- `DocumentWriter` ahora devuelve `Result<EditionWriterError, SerializedEntry>`
  en `createDocument` y `updateDocument`; `HttpDocumentWriter` captura errores de
  red y respuestas HTTP fallidas. `SaveDocument` dejó de envolver la llamada en
  `try/catch` y maneja el `Result` devuelto por el writer.

## [0.5.0] - 2026-09-11

### Added
- `ContentRepository` ahora expone `create(document)` y `update(document)` en lugar del ambiguo `save(document)`.
- Errores de dominio para operaciones de escritura: `DocumentAlreadyExistsError`, `DocumentNotFoundError`, `InvalidDocumentIdError` y `ParentNotFoundError`.
- `FileSystemRepository.create()` y `GitHubRepository.create()` para crear documentos nuevos con validación de duplicados.
- `FileSystemRepository.update()` y `GitHubRepository.update()` para actualizar documentos existentes; devuelven error si el documento no existe.
- `POST /api/documents` para crear documentos con validación de ids, padres y conflictos.
- `PATCH /api/[...slug]` ahora actualiza documentos existentes y devuelve 404 cuando no existen.
- `Result<T, E>` con helpers `ok()` y `err()` en `src/shared/utils/result.ts`.
- UI de creación de documentos: formulario `NewDocumentForm.astro` y página `/{slug}/new` con redirección al editor tras crear.
- Botón "Nuevo" en el header para crear documentos desde cualquier página.
- `MemoryRepository` como fuente `memory` en `createContentRepository()` para facilitar tests.
- `src/Application.ts` como **composition root** modular que ensambla `DocumentModule`, `NavigationModule` y `PublishingModule`.
- Casos de uso explícitos en `document/application/`: `CreateDocument`, `UpdateDocument`, `GetDocument`, `GetAllDocuments`.
- `DocumentsGraph` en `src/navigation/infraestructure/DocumentsGraph.ts` con aristas de dependencia (`parent-child`, `sibling-order`, `proxy-target`, `internal-link`).
- `NavigationService` en `src/navigation/application/navigationService.ts` para breadcrumbs, sidebar, padres, hijos e invalidación.
- `PublishingModule` en `src/publishing/index.ts` con ciclo de vida explícito y acceso a `pagePublisher`, `renderedPageCache` e `invalidatePagesController`.
- Webhook de GitHub (`/api/webhook/github`) compuesto desde `Application` e invalidando caché a través del grafo de dependencias.
- Documentación de decisiones en `src/content/nanobook-project/arquitectura/`:
  - `composicion-raiz-modular.md`
  - `refactorizacion-grafo-dependencias.md`
  - `webhook-github-arquitectura.md`
  - `thundering-herd-github.md`

### Changed
- **Refactorización a arquitectura modular con composition root**: las páginas Astro y los endpoints ya no instancian repositorios ni cachés directamente; consumen `getApp()`.
- `src/document/index.ts` ahora exporta `DocumentModule` con `static async create()` en lugar de singletones de módulo.
- `src/publishing/index.ts` ahora exporta `PublishingModule` con `static async create()` en lugar de constantes globales.
- `src/navigation/index.ts` ahora exporta `NavigationModule` con `static async create(documents)`.
- `scripts/push-content-to-github.mjs` ahora migra **todos** los archivos dentro de `src/content/` (no solo `.md`) y crea el tree de GitHub sin `base_tree`, de modo que el repositorio remoto sea un reflejo exacto del contenido local.
- Los handlers de la API de documentos reciben casos de uso por inyección y solo adaptan el patrón `Result` a respuestas HTTP.
- `src/pages/api/[...slug].ts` consume `app.documentModule` a través de `getApp()`.
- `src/pages/api/invalidate.ts` consume `app.publishingModule` a través de `getApp()`.

### Fixed
- `TocNav` ya no usa `define:vars` ni importa `/src/shared/utils/scroll-spy` con ruta absoluta en el cliente.
- Corregida la creación de directorios en `NewPage.astro`: al seleccionar "Directorio" se usaba siempre el id `index` en lugar de `{ruta}/index`, lo que sobreescribía el índice raíz.
- Corregida la normalización de ids en `POST /api/documents`: la API normalizaba el id antes de construir el documento, provocando "Inconsistencia de índice" al crear directorios.
- **`503 Backend.max_conn reached` contra la API de GitHub**: agregado in-flight promise deduplication en `GitHubRepository.list()` y `fetchTree()` para que llamadas concurrentes compartan la misma carga en lugar de disparar múltiples requests simultáneos.

## [0.4.2] - 2026-08-26

### Fixed
- `GitHubRepository` ahora cachea el tree de GitHub en Redis con TTL de 5 minutos, reduciendo las llamadas a la API de GitHub a una cada 5 minutos.
- Aumentado el TTL del cache en memoria de documentos de `GitHubRepository` a 5 minutos.
- Creado helper compartido `src/shared/utils/redis.ts` para conexiones Redis.

## [0.4.1] - 2026-08-26

### Fixed
- `GitHubRepository` ahora descarga archivos Markdown desde `raw.githubusercontent.com` en lugar de la API de GitHub, evitando errores 403 por rate limit en producción.
- Actualizados tests de `GitHubRepository` para reflejar el nuevo formato de respuesta de archivos raw.

## [0.4.0] - 2026-08-26

### Added
- `RedisRenderedPageCache` en `src/rendering/adapters/cache/redis-page-cache.ts` para persistir cuerpos renderizados en cualquier servidor Redis compatible.
- Soporte de `CACHE_BACKEND=redis` en `src/rendering/adapters/cache/factory.ts`.
- `MemoryRepository` en `src/document/adapters/repository/memory-repository.ts` para tests y desarrollo.
- `resolveProxies()` en `src/document/parse/proxy.ts` para resolver referencias `ref` sobre listas de `Document` sin depender de `astro:content`.

### Changed
- **SSR puro**: Astro siempre usa `output: "server"`; eliminado `OUTPUT_MODE` y el modo estático/dinámico.
- `content.config.ts` carga solo archivos locales de `src/content/`; GitHub ya no pasa por Astro Content Collections.
- `createContentRepository()` ahora usa `CONTENT_SOURCE` (`filesystem` default, `github`) y eliminó la opción `astro`.
- Eliminados `AstroCollectionRepository` y `astro-cache.ts`; la carga pasa exclusivamente por `ContentRepository`.
- `ReferenceResolver`, `CompositeReferenceResolver` e `InternalReferenceResolver` trabajan con `Document` en lugar de `CollectionEntry`.
- `FileSystemRepository` y `GitHubRepository` resuelven proxies en `list()`.
- `GitHubRepository` ahora acepta un `pattern` opcional y excluye `README.md` por defecto.
- `GitHubRepository` cachea la lista de documentos en memoria compartida con TTL configurable (default 60s), reduciendo drásticamente las llamadas a la API de GitHub por petición.

### Removed
- Variable de entorno `OUTPUT_MODE` y modos `static`/`dynamic`.
- `src/document/adapters/repository/astro-collection-repository.ts`.
- `src/document/adapters/cache/astro-cache.ts`.
- `toDocument()` basado en `CollectionEntry` de `src/document/parse/document.ts`.

### Fixed
- Eliminados los warnings `Missing required field "title" in document "readme"` al usar `CONTENT_SOURCE=github` con un repo que contiene `README.md` sin frontmatter.
- Reducida la latencia de navegación cuando `CONTENT_SOURCE=github` evitando múltiples fetches del árbol y contenido de GitHub en cada petición.

### Docs
- Actualizada guía de despliegue en Vercel (`despliegue-vercel.md`) para recomendar Upstash Redis en lugar de Vercel KV (deprecado).
- Actualizado `plan-fase-7-isr-modo-dinamico.md` con el backend Redis y variables de entorno.
- Añadida sección de pruebas locales con `vercel dev` y Redis en `despliegue-vercel.md`.
- Actualizado `content-model-architecture.md` para reflejar el modelo SSR puro y `ContentRepository` como única fuente de verdad.
- Actualizado `README.md` con el modelo SSR puro y `CONTENT_SOURCE`.
- Nuevo plan de transición a SSR puro en `src/content/nanobook-project/arquitectura/plan-transicion-ssr-puro.md`.

## [0.3.0] - 2026-08-25

### Fixed
- `resolveReference` en `src/document/core/proxy.ts` resolvía mal las referencias relativas de documentos no índice porque usaba el propio ID como directorio base. Ahora usa el directorio padre para archivos normales y el propio ID para índices, alineado con el campo `index` del frontmatter.
- Editor cargaba siempre el documento staged anterior porque `sessionStorage` usaba una clave global compartida. Ahora el stage se valida por ID de documento y se limpia al salir del flujo edit/preview.

### Added
- Sistema extensible de resolutores de referencias en `src/document/core/reference/`.
- `ref` ahora soporta referencias locales fuera de `src/content/` (`ref: /README.md` o `ref: { source: "local", path: "README.md" }`).
- `ref` ahora soporta referencias a documentos en repositorios de GitHub (`ref: github:owner/repo/path.md` o `ref: { source: "github", owner, repo, path, branch? }`).
- `parseFrontmatter` extraído a `src/document/core/frontmatter.ts` para compartirlo entre loaders y resolutores.
- Vitest como runner de tests con scripts `test` y `test:watch`.
- Suite inicial de tests de contrato para `src/navigation/core/builder.ts` y sus helpers (`getBreadcrumbs`, `getSidebarEntries`, `getImmediateChildren`, `getParentEntry`).

### Docs
- Actualizada la documentación de carga, mapeo y navegación en `src/content/nanobook-project/arquitectura/content-model-architecture.md`, `src/content/nanobook-project/arquitectura/api-de-navegacion.md` y `src/content/nanobook-project/arquitectura/storage-adapters.md`.
- `src/content/nanobook-project/navigation-api.md` ahora enlaza al documento canónico en `arquitectura/api-de-navegacion.md`.
- Nueva sección de documentación del módulo `src/rendering/` en `src/content/nanobook-project/editor/rendering/`.
- Nueva documentación de documentos proxy en `src/content/nanobook-project/arquitectura/proxy-documents.md`.
- Nuevo informe de factibilidad sobre recompilado incremental en `src/content/nanobook-project/arquitectura/informe-factibilidad-recompilado-incremental.md`.
- Nuevo plan de preparación para el grafo de dependencias en `src/content/nanobook-project/arquitectura/plan-preparacion-grafo-dependencias.md`.

### Changed
- `src/navigation/core/builder.ts` ya no filtra borradores; el filtrado es responsabilidad de `ContentRepository`.
- `src/navigation/core/builder.ts` ahora delega la construcción del árbol en `buildDocumentGraph()` de `src/navigation/core/graph.ts`; `NavigationTree` sigue siendo la interfaz pública.
- `src/pages/[...slug]/index.astro` y `src/pages/[...slug]/edit.astro` ahora usan `NavigationService` en lugar de construir `nodeMap` manualmente.
- `DocumentGraph` ahora modela aristas de dependencia: `parent-child`, `sibling-order`, `proxy-target` e `internal-link`, con métodos `getDependencies(id)` y `getDependents(id)`.
- Nuevo extractor de links internos en `src/document/core/link-extractor.ts`.
- Lógica de resolución de referencias relativas extraída a `src/document/core/reference/path-resolver.ts` y reutilizada por `InternalReferenceResolver`.
- Nuevo motor de invalidación en `src/navigation/core/invalidation.ts` con `computeInvalidatedIds()`; soporta scopes `content`, `metadata` y `all` para `DocumentChange`.
- `DocumentGraph` expone `getIncomingEdges(id)` para permitir la propagación de invalidaciones.
- Nuevo `ContentChangeService` en `src/document/core/change-service.ts` que orquesta detección de cambios, grafo de dependencias e invalidación.
- Nuevo `FileSystemRepository` en `src/document/adapters/file-system-repository.ts` para leer contenido sin depender de Astro.
- Nuevo sistema de snapshots con hashes (`src/document/core/snapshot.ts`): `hashDocument()` y `computeDocumentChanges()` detectan `added`, `removed` y `modified` con scope `content`/`metadata`/`all`.
- Nuevo script `pnpm content:changes` (`scripts/detect-content-changes.ts`) que compara contra `.nanobook/content-snapshot.json` e imprime el `ChangeSet` y los documentos invalidados.
- Nuevo `RenderedPageCache` en `src/rendering/core/page-cache.ts` e implementación filesystem en `src/rendering/adapters/file-system-page-cache.ts`.
- Nuevo `PageRenderer` en `src/rendering/core/page-renderer.ts` para renderizar cuerpos de documentos fuera del pipeline de Astro.
- Nuevo script `pnpm content:render` (`scripts/render-invalidated.ts`) que detecta cambios y regenera solo los cuerpos de los documentos invalidados, guardándolos en cache.
- `.nanobook/` añadido a `.gitignore` para excluir snapshots y caches locales.
- Nueva documentación del estado actual del recompilado incremental en `src/content/nanobook-project/arquitectura/recompilado-incremental-estado-actual.md`, incluyendo flujo de principio a fin.
- Unificación de scripts `content:changes` y `content:render` bajo `scripts/content.ts` con subcomandos `status` y `render`; `content:changes` pasa a ser `content:status`.
- Nueva utilidad `shouldRebuildNavigationTree()` en `src/navigation/graph/invalidation.ts` para decidir si un cambio requiere recalcular el árbol de navegación o solo re-renderizar contenido.
- Reorganización estructural de `src/` por dominios: `document/`, `navigation/`, `rendering/`, `edition/` divididos en `model/`, `parse/`, `change/`, `reference/`, `graph/`, `service/`, `page/`, `adapters/`, `client/` y `ui/`.
- Consolidación de persistencia de snapshots en `src/document/change/snapshot.ts`.
- Agrupación de implementaciones de `ContentRepository` en `src/document/adapters/repository/`.
- Agrupación de resolutores de referencias en `src/document/adapters/reference/`.
- Reubicación de utilidades de cliente (`scroll-spy`, `render-service`, workers, CodeMirror) a `shared/client` o `edition/client` según corresponda.

### Fixed
- `src/content/nanobook-project/meta/readme.md` restaurado como proxy a `README.md` de la raíz del proyecto.

## [0.2.0-alpha.1] - 2026-08-22

### Added
- Editor integrado por documento: vista de edición en `/{slug}/edit` usando CodeMirror 6.
- `src/components/DocumentEditor/` con componente Astro y módulo de setup de CodeMirror, diseñado para permitir cambiar de editor en el futuro.
- `src/lib/editor/document.ts` para leer y escribir archivos Markdown de `src/content/`.
- `src/lib/editor/vite-plugin.ts` para exponer endpoints de edición solo en el servidor de desarrollo.
- Botón "Editar" en el header de páginas de documento y botón "Ver" en la vista de edición.
- Prop `hideToc` en `Layout.astro` para ocultar el TOC en la vista de edición.
- `parseDocument(entry)` en `src/lib/document.ts` para extraer headings del contenido sin depender del loader ni de la extensión del archivo.
- Loader `github` en `src/loaders/github/` para cargar contenido Markdown desde un repositorio de GitHub.
- Loader `mixed` en `src/loaders/mixed.ts` para combinar múltiples loaders en una sola colección.
- Script `scripts/push-content-to-github.mjs` para poblar el repositorio `nanobook-content` desde el contenido local.
- Capa de dominio `src/core/` con tipos `Document`, `DocumentMetadata` y `ContentRepository`.
- `AstroCollectionRepository` en `src/core/content/repository.ts` como adapter storage-agnostic para Astro.
- `NavigationBuilder` en `src/core/navigation/builder.ts` con `NavigationTree` cacheado.
- Interfaz `DocumentRenderer` en `src/core/rendering/types.ts` para separar renderizado de almacenamiento.
- Campo `position` en el frontmatter para controlar el orden de documentos en índices y sidebar.
- Documentación de arquitectura en `src/content/nanobook-project/arquitectura/content-model-architecture.md`.
- Documentación de la API de navegación en `src/content/nanobook-project/navigation-api.md`.
- `MemoryRepository` en `src/core/content/adapters/memory-repository.ts` para tests y desarrollo.
- Stub `DatabaseRepository` en `src/core/content/adapters/database-repository.ts` para el futuro adapter de base de datos.
- Documentación de storage adapters en `src/content/nanobook-project/arquitectura/storage-adapters.md`.

### Changed
- Refactor de `DocumentEditor` a una arquitectura componentizada:
  - Extracción de `src/editor/core/stage-document.ts` para gestionar `sessionStorage` del documento en edición.
  - Extracción de `src/editor/core/parse-staged-document.ts` para reconstruir `Document` desde el contenido del editor.
  - Extracción de `src/editor/core/save-document.ts` para centralizar la llamada `PATCH` a `/api/:id`.
  - Nuevos componentes visuales `EditorToolbar.astro` y `EditorStatus.astro` bajo `src/editor/components/`.
  - `DocumentEditor.astro` ahora solo orquesta los módulos anteriores y la instancia de CodeMirror.
- Reubicación de `TableOfContents` e `IndexList` dentro del dominio de documentos:
  - `src/tableOfContents/` → `src/document/components/TableOfContents/`
  - `src/documentIndex/` → `src/document/components/IndexList/`
  - `src/tableOfContents/core/scroll-spy.ts` → `src/document/core/scroll-spy.ts`
- Reorganización de `src/content/nanobook-project/` en subcarpetas temáticas (`general`, `arquitectura`, `layout`, `sidebar`, `table-of-contents`, `versionado`) con índices propios y referencias internas actualizadas.
- Refactor de `src/lib/content.ts`: elimina `getHeadings()` y su dependencia del filesystem.
- `src/pages/[...slug].astro` ahora consume headings a través de `parseDocument(entry)`.

- Loader de GitHub: pre-renderiza el Markdown con `renderMarkdown()` para que `render(entry)` muestre el cuerpo del documento.
- Loader de GitHub: excluye `README.md` del patrón para evitar errores de validación de schema.
- Modo de despliegue configurable mediante `OUTPUT_MODE` (`static` / `dynamic`) en `astro.config.mjs`.
- Adapter de servidor `@astrojs/node` para el modo dinámico.
- `src/content.config.ts` ahora usa solo `glob` en modo estático y solo `github` en modo dinámico; no se mezclan fuentes.

### Fixed
- Renderizado de listas de tareas (checkboxes) al usar `remark`/`unified` añadiendo `remark-gfm` al pipeline.
- TOC no resaltaba la sección visible porque los headings renderizados no tenían `id`; se añadió `rehype-slug` al pipeline.
- Build fallaba al usar `OUTPUT_MODE`: `astro.config.mjs` ahora lee `process.env.OUTPUT_MODE` y las rutas server-only (`preview`, `api`) ajustan `prerender` según el modo.
- Tooltips del sidebar no se mostraban al hacer hover en modo colapsado.
- Loader de GitHub: coerción de fechas ISO a `Date`, soporte para saltos de línea CRLF, generación de IDs alineada con la convención de Astro (`index.md`) y uso de `picomatch` para soportar archivos en la raíz del repositorio.
- Botones de toggle (ancho de contenido, tema, TOC, sidebar) y listeners globales ahora funcionan correctamente tras navegar con `ClientRouter` de Astro; se migraron a scripts tipo módulo bajo `astro:page-load` y se añadieron scripts de restauración de estado en `astro:after-swap`.
- `DocumentEditor` ahora se reinicializa correctamente al volver de la vista preview con `ClientRouter`; se destruye la instancia de CodeMirror en `astro:before-swap` y se vuelve a crear en `astro:page-load` consultando el DOM actual.
- Vista `preview` ahora se renderiza correctamente en cada transición de `ClientRouter` (editor → preview → editor → preview), escuchando `astro:page-load` y manejando el caso de `sessionStorage` vacío.
- `MarkdownItRenderer` ahora usa el motor de regex de JavaScript de Shiki (`createJavaScriptRegexEngine`) en lugar del motor Oniguruma/WASM, evitando errores de carga dinámica de WASM dentro del Web Worker de preview.
- `MarkdownRenderClient` vuelve a usar IDs de petición y un `Map` de promesas pendientes, eliminando la cancelación por terminación del worker que perdía respuestas.
- Nuevo servicio compartido `src/services/render.ts` que coordina el renderizado entre editor y preview: evita duplicados, descarta renders obsoletos y notifica por `BroadcastChannel` cuando el HTML está listo.
- `DocumentEditor` fuerza un render en `astro:before-swap` para que el preview funcione incluso si el usuario navega antes de que termine el debounce de 1 s.
- `preview.astro` ahora inicia el render como respaldo si no hay contenido renderizado, muestra "Generando preview..." mientras espera y se actualiza por `BroadcastChannel` cuando termina cualquier render en curso.

## [0.1.0] - 2026-08-09

### Added
- Layout base con modo de ancho de contenido `constrained` / `full`.
- Header sticky que se adapta al ancho del modo de contenido.
- `SidebarNav` atómico con modo expandido/colapsado, tooltips y toggle.
- `TableOfContents` atómico con scroll spy, indicador visual y modo estándar/compacto.
- `ContentWidthToggle` para alternar entre ancho constrained y full.
- `ThemeToggle` con iconos SVG de sol/luna y brillo en modo oscuro.
- Íconos SVG consistentes con la identidad visual minimalista.
- Scroll vertical en `SidebarNav` con header fijo.
- Estilo global de scrollbar para el proyecto.
- Documentación del proyecto en `src/content/nanobook-project/`.

### Changed
- Migración del layout principal de grid a flex.
- Sidebar declarado con estilos condicionales en componentes hijos mediante `data-sidebar-mode`.
- TOC refactorizado a componentes atómicos basados en IDs y eventos personalizados.
- TOC en modo compacto: fondo con blur, índices más compactos, scrollbar estilizado, animación de despliegue y header sticky con borde inferior.
- Scrollbar de `SidebarNav` oculto para evitar que ocupe espacio en el contenedor.

### Fixed
- Ciclo infinito entre eventos `sidebar:mode` y `toc:mode` en `ContentWidthToggle`.
- Flash inicial del TOC al restaurar el modo guardado desde `localStorage`.
- Truncamiento de ítems largos en la lista del sidebar.
- Comportamiento responsive del header, breadcrumb y TOC en mobile.
- Sidebar en mobile: ahora muestra el texto completo en el drawer, independientemente del modo `collapsed` guardado.

[Unreleased]: https://github.com/usuario/nanobook/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/usuario/nanobook/compare/v0.4.4...v0.5.0
[0.3.0]: https://github.com/usuario/nanobook/compare/v0.2.0-alpha.1...v0.3.0
[0.2.0-alpha.1]: https://github.com/usuario/nanobook/compare/v0.1.0...v0.2.0-alpha.1
[0.1.0]: https://github.com/usuario/nanobook/releases/tag/v0.1.0
