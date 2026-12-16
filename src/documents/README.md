# Documents

> Módulo que posee el ciclo de vida de los documentos Markdown de un nanobook (crear, leer, editar, mover, borrar, proxificar y proteger con contraseña) y la experiencia de edición/preview en el navegador.

**Nivel:** Núcleo  ·  **Entornos:** browser / server

## Qué hace
- **Servidor.** Es dueño del agregado `Document` (identidad estable, ruta mutable, revisión, frontmatter) y de su persistencia SQL con concurrencia optimista (`DrizzleContentRepository`).
- Casos de uso de escritura (`CreateDocument`, `UpdateDocument`, `DeleteDocument`): al crear sin `layout` se copia el del índice padre (o el por defecto); al actualizar, omitir `layout` conserva el actual y `layout: {}` lo vacía. Cada uno exige permiso `write` vía `Authorizer`, fija en el servidor identidad, dueño y auditoría, y publica eventos `document.*`.
- Casos de uso de lectura (`GetDocument`, `GetAllDocuments`, `ReadDocument`, `ListReadableDocuments`, `ViewDocuments`): leen los documentos almacenados y aplican la protección por contraseña en un único punto (`ReadDocument`). `ViewDocuments` es la capacidad que consumen otros módulos (navigation) para listar los documentos de un nanobook ya acotados al lector.
- Casos de uso de agente (`ListDocumentsForActor`, `ReadDocumentForActor`): leen a través de `ListReadableDocuments`/`ReadDocument` (que autorizan) y traducen `denied` a `AccessDeniedError`; leen con la identidad de un actor delegado (sin grants de contraseña); un documento protegido se trata como acceso prohibido. `registerDocumentAgentTools` registra con ellos y con `CreateDocument`/`UpdateDocument` las herramientas `list_documents`, `get_document`, `create_document` y `update_document` mediante el `RegisterTools` recibido.
- Protección por contraseña de documentos: `DocumentPasswordAdmin` (`set`/`clear`), `UnlockDocument` (scrypt, grants firmados con HMAC en cookie, límite de intentos) más la política `DocumentPasswordPolicy`.
- Caché de fuentes de documento por nanobook, invalidada por eventos (en memoria o Runtime Cache de Vercel).
- **Navegador.** Editor con borrador (staged), render de preview en un Web Worker, guardado/renombrado/borrado/creación contra la API HTTP, y las páginas Astro de lectura, edición, creación y preview (`browser/ui/pages/`).

No hace: no decide quién puede leer/escribir un nanobook (la regla la decide `NanobookAccessPolicy` en `authorization`; documents la **pregunta** en todas sus lecturas —`ReadDocument`, `ListReadableDocuments`, `ViewDocuments`— y en sus páginas de edición, sin depender de que el llamador lo haya hecho); no renderiza Markdown en el servidor (`rendering`); no calcula navegación (`navigation`, que solo consume sus eventos); no gestiona usuarios (`auth`).

## Cómo está construido
```text
documents/
  server/
    index.ts                    # DocumentModule (compositor) + exports públicos
    layoutPieces.ts             # documentsLayoutPieces: `toc` (tabla de contenidos, `left-side`/`right-side`) y los diálogos de la edición `protection`, `document-settings` y `document-layout` (`overlay`, ocultos al autor)
    domain/
      Document.ts               # agregado: id, path, revisión, metadatos, redacted(), withSecured(), moveTo(), getLayout()
      layout/DocumentLayout.ts  # objeto de valor del `layout` del frontmatter: parse, placements(), toFrontmatterYaml()
      DocumentId.ts, DocumentPath.ts, DocumentReference.ts, DocumentSnapshot.ts
      types.ts, errors.ts, hash.ts, Heading.ts
      events/                   # DocumentCreated / Updated / Deleted
      ports/                    # ContentRepository, DocumentParser, LayoutValidator
      access/                   # AccessGrantPolicy, puertos de acceso (ports.ts)
    application/
      layout/checkLayout.ts     # parseo estricto y validación del layout, común a crear y actualizar
      Create/Update/DeleteDocument, GetDocument, GetAllDocuments, ReadDocument, ListReadableDocuments, ViewDocuments
      agents/                   # ListDocumentsForActor, ReadDocumentForActor (lecturas autorizadas de un actor delegado)
      DocumentSourceCache.ts (puerto), publishAll.ts
      access/                   # documentAccess (guardas de lectura, escritura y visibilidad del conjunto), DocumentPasswordAdmin, UnlockDocument
      dto/                      # DocumentInput, Create/UpdateDocumentRequest, SerializedEntry
      event-handlers/           # InvalidateDocumentSourceCache
    infraestructure/
      repository/DrizzleContentRepository.ts
      database/DrizzleDocumentSchema.ts   # tablas document, document_access, document_unlock_attempt
      access/                   # DocumentPasswordPolicy, Drizzle*Repository/Limiter, HmacAccessGrantCodec, ScryptPasswordHasher
      agents/registerDocumentAgentTools.ts  # define las herramientas de agente y traduce sus errores (documentToolErrors.ts)
      cache/                    # InMemory/Vercel DocumentSourceCache + createDocumentSourceCache
      parse/                    # UnifiedDocumentParser (headings h2-h3), FrontmatterParser
      rest/                     # controladores HTTP, DocumentRouteGuard (lectura de páginas), GrantCookie, utils, mappers/toDocumentInput
  browser/
    index.ts                    # EditionModule (compositor) + export de DocumentChanged
    components/TableOfContents/ # TableOfContents (prop `context`: toma los títulos del `DocumentPageContext`; en vista angosta llena el panel derecho del layout), TocNav, TocIndicator, TocToggle (modo compacto, solo en la columna; se guarda en la cookie `nanobook-toc-mode`, que `TableOfContents` lee en el servidor)
    domain/                     # model/StagedDocument, ports, errors, events/DocumentChanged
    application/                # RenderPreview, InitializeEditor, HandleEditorChange, SaveDocument, RenameDocument,
                                # DeleteDocument, CreateDocument, GetRenderedDocument, UpdateDocumentSettings, GetStagedDocument, layoutSelection, ports/DocumentWriter
    infraestructure/            # SessionStorageDocumentStorage, HttpDocumentWriter,
                                # renderer/ (UnifiedMarkdownRenderer, WorkerMarkdownRenderer + worker-entry + protocol)
    ui/
      components/               # DocumentEditor, EditorController, DocumentControls/EditorControls (+ DocumentControlsRail, DocumentControl), DocumentUnlockForm,
                                # DocumentActionLink
      pages/                    # DocumentPage, EditPage, NewPage, PreviewPage y sus *Controller.astro (scripts cliente)
```

**Capas del servidor**
- **domain:** `Document` valida `path`/`id`, exige que `nanobook: true` solo vaya en un índice, y genera el frontmatter inicial. `DocumentPath` distingue ruta interna (`a/index`) de pública (`a`) y resuelve enlaces relativos. `DocumentId` es un UUID por defecto. `DocumentSnapshot` serializa/deserializa para la caché. Errores tipados en `errors.ts` (`DocumentAlreadyExistsError`, `DocumentRevisionConflictError`, `ParentNotFoundError`, `InvalidDocumentLayoutError`, etc.). `DocumentLayout` guarda la declaración `layout` (región → piezas) como dato plano en `DocumentMetadata.layout`; `LayoutValidator` es el puerto con el que `CreateDocument`/`UpdateDocument` la validan contra el registro de piezas (lo implementa `application` con `layouts`), y una declaración inválida responde `InvalidDocumentLayoutError` (422, con sus `issues`).
- **application:** un caso de uso por clase con `execute(...)` que devuelve `Result`. `UpdateDocument` arrastra a los descendientes cuando se renombra un índice y solo el documento editado lleva `expectedRevision`. `DeleteDocument` borra el subárbol solo si el documento es un índice.
- **infraestructure:** persistencia Drizzle/libSQL con borrado lógico (`deletedAt`), índices únicos sobre rutas vivas y transacciones para `updateMany`/`deleteMany`.

**Puertos y adaptadores (servidor)**
| Puerto | Adaptador |
|---|---|
| `ContentRepository` | `DrizzleContentRepository` |
| `DocumentParser` | `UnifiedDocumentParser` (remark; headings h2-h3) |
| `DocumentSourceCache` | `InMemoryDocumentSourceCache`, `VercelDocumentSourceCache` (según `VERCEL === "1"`) |
| `DocumentAccessRepository` | `DrizzleDocumentAccessRepository` |
| `PasswordHasher` | `ScryptPasswordHasher` (`scrypt$N$r$p$salt$hash`) |
| `AccessGrantCodec` | `HmacAccessGrantCodec` (HKDF sobre `BETTER_AUTH_SECRET`) |
| `UnlockAttemptLimiter` | `DrizzleUnlockAttemptLimiter` |
| `Policy` (de `authorization`) | `DocumentPasswordPolicy` |

**Puertos y adaptadores (navegador)**
| Puerto | Adaptador |
|---|---|
| `DocumentStorage` | `SessionStorageDocumentStorage` (claves `nanobook:edition:<id>:{staged,preview,confirmed}`) |
| `DocumentWriter` | `HttpDocumentWriter` (usa `/api/nanobooks/{nanobookId}/documents/...`, tomando `nanobookId` de `[data-nanobook-id]`) |
| `PreviewRenderer` | `WorkerMarkdownRenderer` (Worker) / `UnifiedMarkdownRenderer` (dentro del Worker, sobre `MarkdownEngine`) |

**Eventos**
- Emite (servidor): `document.created`, `document.updated`, `document.deleted` (`documentId`, `nanobookId`). `CreateDocument` publica además un evento por el índice padre; los renombrados de índice publican uno por documento movido. Los consume `InvalidateDocumentSourceCache` (aquí) y `navigation/server` (invalidación de su grafo).
- Emite (navegador, bus propio `EventTargetEventBus`): `document.changed` desde `RenderPreview` al guardar un preview; lo consumen `PreviewPageController.astro`.

**Persistencia / caché / externos**
- Tablas `document`, `document_access`, `document_unlock_attempt` (`DrizzleDocumentSchema.ts`; referencian `nanobook` y `user`).
- Caché de fuente: clave `nanobookId:publicPath`. En memoria, invalidar un nanobook rota su versión; en Vercel (namespace `document:v3`, que cambió al agregar `layout`) cada entrada lleva la etiqueta `nanobook:<id>` e invalidar expira esa etiqueta. Leer un documento cacheado cuesta una consulta a la caché; un fallo, una lectura más y una escritura. Vercel: TTL 3600 s como tope (la invalidación real es por etiqueta), máx. 2 MB por entrada, fallos de caché tolerados.
- Navegador: `sessionStorage` (documentos serializados y previews; nunca contraseñas) y un Web Worker.

**Librerías relevantes:** `drizzle-orm`/`@libsql/client`, `unified`/`remark-parse`/`mdast-util-to-string`/`github-slugger` (headings), `yaml` (frontmatter del servidor), `@vercel/functions` (Runtime Cache), `node:crypto` (scrypt/HMAC/HKDF).

## Cómo se usa
- **Servidor** (`server/index.ts`): `DocumentModule.create(eventBus, authorization, agentTools, agentGuides, documentLayouts)` (`documentLayouts`: `{ validate, defaultLayout }`) compone repositorio, casos de uso, caché, controladores, **registra `DocumentPasswordPolicy`** en `authorization` y registra sus herramientas con el `RegisterTools` `agentTools` y su guía `documents` (con la regla del documento índice) con el `RegisterGuides` `agentGuides` (tipos de `agents/server`). No lo crea `Application` directamente: lo crea `NanobookModule` (que le reenvía las capacidades) y se accede como `app.nanobookModule.documentModule` (también lo reciben `navigation` y `spreadsheets/server`). Exporta tipos (`Document`, `Heading`, `DocumentPageContext`, DTOs, `ReadDocumentResult`), eventos, `ResolvedDocumentRoute`, `DocumentId`, `DocumentPath` y errores `DocumentAlreadyExistsError`/`DocumentRepositoryError`/`DocumentRevisionConflictError`. `DocumentPageContext` (`{ nanobookSlug, documentPath, headings }`) es lo que sus páginas (`DocumentPage`, `EditPage`, `NewPage`, `PreviewPage`) saben de la ruta: lo arman una vez y lo pasan a `Layout` junto con el `layout` del documento (`document.getLayout().placements()`; lo reenvía a las piezas de las regiones: migas, lateral de navigation, tabla de contenidos) y, en `DocumentPage`, al cuerpo del documento (que lo reenvía a sus bloques, como `index-list`). Solo `DocumentPage` trae títulos; las demás pasan `headings: []`. `documentsLayoutPieces` son las piezas `toc` y `protection` que `Application` registra en el registro de piezas del layout. `protection` es un diálogo (`role="dialog"`) de la región `overlay` que solo se dibuja si el contexto trae `editing` (`{ nanobookId, documentId, secured, layoutCatalog }`, lo arma solo `EditPage`; `layoutCatalog` sale de `layoutCatalog(app.layoutPieces)` y lista las piezas que el autor puede elegir por región); `EditPage` suma `protection`, `document-settings` y `document-layout` a las piezas que declara el documento y las abren los botones de `EditorControls` (`data-overlay-trigger`, que despliega el layout). Todas sus capacidades de lectura autorizan (`readDocument`, `readDocumentForWrite`, `listReadableDocuments`, `viewDocuments`, `canWriteDocuments`); `GetDocument` y `GetAllDocuments` son piezas internas de esos casos de uso y no se exponen.
- **Navegador** (`browser/index.ts`): `EditionModule.create()` (expuesto como `app.editionModule` en `application/browser/Application.ts`) compone el flujo de edición. Nota: el nombre de la clase es `EditionModule`, no `DocumentModule`.

Lectura desde una página (`pages/n/[nanobookSlug]/[...slug]/index.astro`), en el frontmatter y después de `nanobookModule.resolveRoute` (que solo resuelve el slug):
```ts
const read = await documentModule.resolveDocumentRoute({
  nanobookId, path: Astro.params.slug, request: Astro.request, response: Astro.response,
  userId: async () => (await getSession())?.id, // sesión memorizada: se lee solo si una política la pide
});
if (read instanceof Response) return read; // 404 en texto plano (nanobook ilegible o documento inexistente)
// read: { document, challenged }; status y cabeceras ya fijados en Astro.response
```
`resolveDocumentRoute` (`DocumentRouteGuard.resolve`, en `infraestructure/rest/DocumentRouteGuard.ts`) lee el grant de la cookie, llama a `readDocument` (que autoriza nanobook y contraseña en una sola pregunta), responde 404 si la lectura del nanobook se deniega —para no revelar que existe— y fija `Cache-Control: no-store` en toda lectura, 401 si hay desafío y `X-Robots-Tag: noindex, nofollow` si el documento está protegido. Tiene que llamarse en el frontmatter de la página: Astro crea la respuesta antes de ejecutar los componentes, así que lo que fije `DocumentPage` no llega. Las herramientas de agente usan `readDocument` directamente.
Las páginas de edición llaman, tras `resolveRoute(..., "write")` (que exige sesión), a `documentModule.resolveWriteRoute({ nanobookId, path, userId })` (`DocumentRouteGuard.resolveWrite`), que lee el documento con `readDocumentForWrite` y devuelve `{ document }` para la página, o la respuesta 401/403/404 en texto plano. Las páginas reciben el documento por props: no lo leen por su cuenta. Ambas guardas responden con `accessDeniedPageResponse` de `authorization`: el 404 de una lectura denegada es idéntico al de un slug inexistente de `nanobooks` sin que `documents` conozca su texto.
Escritura desde otro módulo (patrón de `nanobooks`):
```ts
await documentModule.updateDocument.execute(nanobookId, { id, path, title, description, content, expectedRevision }, actorId);
```
Flujo del editor en el navegador: `InitializeEditor` → `HandleEditorChange` (el editor solo tiene el cuerpo: lo guarda en el borrador e invalida la confirmación) y `UpdateDocumentSettings` (los diálogos Propiedades y Diseño de `EditorControls` cambian título, descripción, etiquetas, portada, borrador y layout del borrador; se guardan con `SaveDocument`) → `RenderPreview` (Worker, comparte renders concurrentes, descarta resultados obsoletos) → `SaveDocument` (PATCH, marca confirmado) / `RenameDocument` / `DeleteDocument` / `CreateDocument`.

**Rutas HTTP y páginas**
| Ruta | Qué hace |
|---|---|
| `POST/PATCH/DELETE /api/nanobooks/[nanobookId]/documents/[id]` | Crear, actualizar, borrar (controladores REST, protegidos por `routeProtector`; 400/401/404/409/500) |
| `PUT/DELETE /api/nanobooks/[nanobookId]/document-access` | Fijar/quitar contraseña (`DocumentAccessAdminController`; requiere sesión) |
| `POST /api/nanobooks/[nanobookId]/document-access/unlock` | Público: desbloquea y emite cookie `nbk-grant-*` (solo si el nanobook es legible anónimamente; si no, 404) |
| `/n/[nanobookSlug]/[...slug]` | Lectura (`resolveDocumentRoute` + `DocumentPage`; `no-store` siempre, 401 si hay desafío, `X-Robots-Tag: noindex` en protegidos) |
| `/n/.../edit`, `/n/.../new`, `/n/.../preview` | `EditPage`, `NewPage`, `PreviewPage` (sesión vía `nanobookModule.resolveRoute`; `write` vía `resolveWriteRoute`) |
| `/api/me/documents/*`, `/api/documents/invalidate`, `/api/documents/webhook/github` | Legacy: responden `410` |

## Dependencias
- **Depende de:** `authorization/server` (`Authorizer`, `Subject`, `Policy`, `accessErrorResponse`, `accessToolError`), `agents/server` (solo los tipos `RegisterTools` y `RegisterGuides`), `shared` (contratos `AgentToolDefinition` y `AgentGuideDefinition`, `Result`, `DomainEvent`, `EventBus`, `EventTargetEventBus`, `db`, errores), `nanobooks/server` (tabla `nanobook`, tipo `Nanobook` y rutas), `auth` (tabla `user`, `AuthenticatedUser`), `rendering` (`createMarkdownEngine`, bloques, `RenderedDocument.astro`), `financial-content/browser` y `spreadsheets/browser` (bloques en el Worker), `navigation` (`IndexList`; lo recibe a través del cuerpo del documento, que le reenvía el `DocumentPageContext`), `layouts`, `application` (`getApp` de ambos entornos).
- **Lo usan:** `nanobooks` (crea el módulo y el documento raíz), `navigation` (eventos y grafo de documentos), `spreadsheets` (adaptador `DocumentModuleSpreadsheetDocuments`), `pages/` (API y rutas), `application` (composición), `layouts`/`theme` (referencias puntuales).
- **Acoplamientos a vigilar (frente a AGENTS.md):**
  - `DrizzleDocumentSchema.ts` importa los esquemas de `nanobooks` y `auth` (necesario para las FK, pero acopla persistencia).
  - `browser/` importa valores/tipos de `server/`: `DocumentEditor.astro` importa `serializeEntry` (valor) y `HttpDocumentWriter`/`StagedDocument` importan tipos del `index.ts` del servidor; los tipos son inocuos, pero un valor de servidor en código cliente debe seguir limitado a `dto/SerializedEntry.ts` (puro).
  - El Worker de preview compone `financial-content` y `spreadsheets` (navegador) para igualar el HTML del servidor; hay un test de paridad en `application/shared/MarkdownRendererParity.test.ts`.
  - `DocumentModule` es creado por `NanobookModule`, no por `Application`: la composición global pasa por `nanobooks`.

## Seguridad y autorización
- **Escritura:** `CreateDocument`, `UpdateDocument`, `DeleteDocument` y `DocumentPasswordAdmin` llaman a `requireDocumentWrite` (`application/access/documentAccess.ts`, que pide `write` sobre `{ type: "document", nanobookId }`) antes de tocar nada. El controlador solo valida ruta y sesión (401); el permiso lo decide el caso de uso.
- **Campos controlados por el servidor:** `id`, `author`, `ownerId`, `createdAt`, `updatedAt`, `secured` nunca se aceptan del cliente (`toDocumentInput`, `UpdateDocument`, el editor ya no muestra el frontmatter).
- **Concurrencia:** `expectedRevision` → `DocumentRevisionConflictError` → HTTP 409 con `expectedRevision`/`actualRevision`.
- **Lectura:** `ReadDocument` decide con `authorizeDocumentRead` (`documentAccess.ts`): una sola pregunta `read` sobre el recurso que construye `documentResource` (`attributes.secured`), donde `NanobookAccessPolicy` decide la lectura del nanobook y `DocumentPasswordPolicy` la contraseña (`open` / `protected` / `challenge` / `denied(reason)`). Las listas (`ListReadableDocuments`, `ViewDocuments`) preguntan una vez por la colección (`authorizeDocumentsRead`/`authorizeDocumentsWrite` sobre `documentsResource(nanobookId)`: `{ type: "document", id: "<nanobookId>/*", attributes: { collection: true } }`) y solo vuelven a preguntar por los documentos protegidos. documents solo pregunta por recursos `document`: la regla del nanobook llega sola porque `NanobookAccessPolicy` también aplica a `document`, y `DocumentPasswordPolicy` se abstiene en la colección. Un documento inexistente solo se informa como `not-found` a quien puede leer la colección; el resto recibe la misma denegación que con uno existente, para no revelar el nanobook ni sus rutas. Quien va a modificar un documento lo lee con `ReadDocumentForWrite`, que pregunta `write` sobre el documento antes de leerlo y solo entonces informa si existe (páginas de edición vía `resolveWriteRoute`, `spreadsheets`), `DocumentPage` obtiene sus acciones de edición de `canWriteDocuments` y el desbloqueo (`UnlockDocument`) comprueba por dentro que un anónimo lee los documentos del nanobook antes de buscar el documento. `DocumentPasswordPolicy` **solo restringe** (`abstain`/`challenge`/`deny`, nunca `allow`): el escritor del nanobook queda exento y el lector necesita un grant válido para ese documento. Sin desafío posible, el documento sale redactado (`Document.redacted()`: conserva identidad, título, path, candado y estructura —posición, borrador, raíz de nanobook— y vacía cuerpo, descripción, tags, portada y autor); los agentes (`ReadDocumentForActor`) lo reciben como acceso prohibido.
- **Conjunto para otros módulos:** `ViewDocuments.execute(nanobookId, subject)` decide con `authorizeDocumentsVisibility` (`write` sobre el nanobook) y devuelve un `DocumentsView` `{ visibility: "full" | "restricted", list() }`: en `restricted`, los protegidos salen con `Document.redacted()`. La visibilidad viaja con los documentos, así que ningún consumidor puede pedir `full` por su cuenta; sirve además como clave de caché (navigation). No autoriza la lectura del nanobook (lo hacen las rutas). Mantiene la regla «quien escribe ve todo»: un grant de contraseña no cambia la visibilidad del conjunto.
- **Contraseñas y grants:** scrypt con sal; contraseña de 8 a 128 caracteres; `passwordVersion` se incrementa al fijar o quitar y revoca grants previos; grant HMAC con TTL de 12 h; cookie `HttpOnly; SameSite=Lax` (`Secure` en Vercel); límite de 5 fallos por documento y cliente en 15 min (429 + `Retry-After`), con `clientKey` derivado por hash de la IP.
- Detalle y limitaciones: ver `arquitectura/proteccion-lectura-escritura-documentos`.

## Pruebas
- Colocadas junto a lo que verifican (38 archivos `*.test.ts`): casos de uso (`server/application/*.test.ts`, `access/`, `agents/`, `event-handlers/`), `infraestructure/agents/registerDocumentAgentTools.test.ts`, controladores REST, política y persistencia de acceso (`DrizzleAccessPersistence.test.ts`), cachés, resolutores, repositorio, y en el navegador `EditorFlow`, `Save/Rename/Delete/RenderPreview`, `UpdateDocumentSettings`, `layoutSelection`, `WorkerMarkdownRenderer`, `HttpDocumentWriter`, `SessionStorageDocumentStorage`. Fábricas de apoyo en `application/test/factories.ts` (cada entorno).
- Migración única del layout a los documentos existentes: `npm run documents:migrate-layout` (`scripts/migrate-document-layout.ts`; `:staging` para staging), que escribe el layout por defecto en los documentos sin `layout`. Ejecutar: `npx vitest run src/documents` (suite completa: `npm test`, que incluye la config Astro).

## Decisiones y límites conocidos
- **El layout se declara aquí, por ahora:** el `layout` del frontmatter (`DocumentLayout`, `InvalidDocumentLayoutError`, la copia desde el índice padre) vive en documents; layouts solo valida las piezas por el puerto `LayoutValidator` y dibuja. La dirección prevista es que documents ofrezca secciones de frontmatter registrables (parse estricto al escribir, tolerante al leer, serialización, incluidas en hash y caché) y que layouts sea dueño de la suya, dejando documents sin saber qué es un layout. Se hará cuando un segundo módulo necesite guardar su propia sección; entonces habrá que resolver el hook de valor inicial al crear (hoy, copiar el layout del índice padre), cómo componer el esquema de entrada de la API y del agente con las secciones registradas, y un error 422 genérico de sección inválida.
- **Pendientes conocidos:** `UnifiedMarkdownRenderer` tiene un `TODO` para extraer headings del preview (TOC); `GetAllDocuments` devuelve `[]` ante un fallo del repositorio (error silenciado); la cookie del grant tiene `Path=/n`, por lo que solo viaja a rutas bajo `/n`.
