# Agentes

> Registro de herramientas de agente y servidor MCP remoto (`POST /mcp`) con identidad OAuth delegada y auditoría de escrituras. Cada módulo define sus propias herramientas; `agents` las monta.

**Nivel:** Capa superior  ·  **Entornos:** server

## Qué hace
- Implementa el contrato `AgentToolRegistry` (definido en `shared/server/agents`) con `McpToolRegistry`: cada herramienta se declara con nombre, descripción, scope, esquema `zod` y `handler`, y el registro la envuelve con la comprobación de scope, la auditoría de escrituras, el mapeo de errores y el formato del resultado.
- `AgentModule.create(blocks)` crea el registro y expone `registry: AgentToolRegistry` para que `nanobooks` y `documents` (que lo reciben por composición) definan allí sus herramientas; `createMcpServer(actor)` monta todas las registradas en un `McpServer` nuevo por solicitud, con las instrucciones para el cliente (`NANOBOOK_MCP_INSTRUCTIONS`).
- Traduce el token OAuth verificado a un `AgentActor` (`actorId`, `oauthClientId`, `scopes`) con `readMcpActor`.
- Es dueño de las herramientas de autoría de bloques (`get_markdown_blocks_guide`, `validate_markdown_blocks`) y del aviso de bloques inválidos que acompaña a `create_document`/`update_document` (el guardado nunca se bloquea). El aviso de cuerpo escrito en un índice lo decora `documents`, que es dueño de la regla de índice.
- Exige dos controles: scope OAuth (`nanobooks:read` / `nanobooks:write`, en el registro) y autorización por recurso (en el caso de uso de cada módulo, vía `Authorizer`).
- Audita en base de datos cada escritura correcta (`agent_operation_audit`).
- NO importa `documents` ni `nanobooks` (lo verifica `boundary.test.ts`); NO expone eliminaciones; NO gestiona OAuth/CIMD (lo hace `auth`); NO conoce los bloques financieros (los recibe por el puerto `MarkdownBlockAdvisor`); NO puede superar contraseñas de documento.

## Cómo está construido
```text
src/agents/
  boundary.test.ts              # ningún archivo de producción importa documents/ ni nanobooks/
  server/
    application/
      dto.ts                    # AgentActor
      errors.ts                 # AgentScopeDeniedError
      blockNotes.ts             # formatBlockIssues, joinNotes (avisos de guardado)
      registerAuthoringTools.ts # guía y validación de bloques + aviso de bloques inválidos
      ports/                    # AgentAuditWriter, MarkdownBlockAdvisor
    infrastructure/
      mcp/                      # McpToolRegistry, baseErrorMapper, McpToolResult (toMcpToolResult, toMcpTextResult), nanobookMcpInstructions
      oauth/                    # McpActorReader (readMcpActor, InvalidMcpActorClaimsError)
      audit/                    # DrizzleAgentAuditWriter
      database/                 # DrizzleAgentAuditSchema (tabla agent_operation_audit)
    index.ts                    # AgentModule (compositor)
```
Nota: este módulo usa `infrastructure/` (con "u"), distinto del `infraestructure/` de `profiles`; AGENTS.md admite ambas grafías.
- **Contrato (`shared/server/agents/AgentToolRegistry.ts`):** `define(tool)` (el nombre es único: un duplicado lanza al registrar), `mapErrors(mapper)` (traduce errores propios de un módulo a `{ code, error }`; el primer mapeador que reconoce el error gana, tras `baseErrorMapper`) y `decorate({ tools, notes })` (añade un aviso a la respuesta correcta de otras herramientas; al montar, `McpToolRegistry` falla si una decoración nombra una herramienta que ningún módulo definió). Una herramienta puede declarar `format: "text"` y `audit(input, value)` (destino `{ nanobookId, documentId? }`).
- **`McpToolRegistry`:** comprueba el scope (falla con `AgentScopeDeniedError`), ejecuta el `handler`, audita si la herramienta declara `audit`, concatena los avisos de las decoraciones (en el orden en que se registraron) y convierte el `Result` en resultado MCP. Un error sin mapeador se responde como 500 genérico.
- **Puertos:** `AgentAuditWriter.write(entry)` (adaptador `DrizzleAgentAuditWriter`); `MarkdownBlockAdvisor` con `guide(): string` y `validate(content): readonly MarkdownBlockIssue[]` (lo implementa `FinancialContentModule.markdownBlockAdvisor`, inyectado por la raíz).
- **Persistencia:** tabla `agent_operation_audit` (`id`, `actor_id`, `oauth_client_id`, `tool_name`, `nanobook_id`, `document_id` nullable, `request_id`, `occurred_at`; índice por `actor_id`).
- **Eventos / caché:** no aplica.
- **Librerías:** `@modelcontextprotocol/server` (`McpServer`, `createMcpHandler`), `zod`, `jose` (tipo `JWTPayload`), `@better-auth/mcp` (`requireMcpAuth`, en la ruta), `drizzle-orm`.

### Herramientas MCP (nombres exactos y parámetros)
Servidor `nanobook` (versión `0.5.1`, igual a `package.json`, pero fijada a mano en el código). Todos los ids/paths son `string` no vacíos. Cada herramienta la define el módulo indicado:

| Herramienta | Definida en | Parámetros | Scope | Autorización de recurso |
|---|---|---|---|---|
| `list_nanobooks` | `nanobooks` | ninguno | `nanobooks:read` | filtra por `actor.actorId` |
| `get_nanobook` | `nanobooks` | `nanobookId` | `nanobooks:read` | `read` sobre el nanobook (`ReadableNanobooks`) |
| `create_nanobook` | `nanobooks` | `name`, `slug`, `visibility?` (`public`\|`private`) | `nanobooks:write` | propio caso de uso; audita |
| `update_nanobook` | `nanobooks` | `nanobookId`, `name?`, `slug?`, `visibility?` | `nanobooks:write` | lo decide `LifeCycle.update`; audita |
| `list_documents` | `documents` | `nanobookId` | `nanobooks:read` | `read` (`ListDocumentsForActor`); solo documentos legibles |
| `get_document` | `documents` | `nanobookId`, `path` | `nanobooks:read` | `read` (`ReadDocumentForActor`); si el documento pide contraseña, `AccessDeniedError` |
| `create_document` | `documents` | `nanobookId`, `path`, `title`, `description`, `content`, `author?`, `cover?`, `tags?` (string[]), `draft?`, `position?` (int) | `nanobooks:write` | `write` (dentro de `CreateDocument`); audita |
| `update_document` | `documents` | los de `create_document` + `id`, `expectedRevision?` (int > 0) | `nanobooks:write` | `write` (dentro de `UpdateDocument`); audita |
| `get_markdown_blocks_guide` | `agents` | ninguno | `nanobooks:read` | no aplica (texto estático) |
| `validate_markdown_blocks` | `agents` | `content` | `nanobooks:read` | no aplica; devuelve `{ valid, issues }` |

`create_document` y `update_document` guardan siempre y la respuesta lleva avisos añadidos con `decorate`: `agents` avisa de bloques inválidos y `documents` avisa si se escribe cuerpo en un índice (`index` o `…/index`); como `agents` se compone antes, el aviso de bloques va primero y el de índice después, unidos en un solo mensaje. `author` por defecto es `actor.actorId`.

## Cómo se usa
- Punto de entrada: `server/index.ts` exporta `AgentModule`, `AgentScopeDeniedError` y los tipos `AgentActor`, `MarkdownBlockAdvisor`, `MarkdownBlockIssue`. `AgentModule.create(blocks)` monta un `McpToolRegistry` con `DrizzleAgentAuditWriter(db)` (el segundo parámetro, `audit`, solo se sustituye en pruebas), registra las herramientas de autoría y expone `registry`. `Application.create()` lo compone **antes** de los módulos de negocio (tras `FinancialContentModule`, que provee el `MarkdownBlockAdvisor`) y pasa `agentModule.registry` a `NanobookModule.create(eventBus, authorization, agentTools)`, que se lo entrega a `DocumentModule.create(...)`.
- Endpoint `src/pages/mcp.ts` (`prerender = false`, solo `POST`):
  ```ts
  requireMcpAuth(app.authServerModule.auth, async (req, claims) => {
    const actor = readMcpActor(claims);
    const handler = createMcpHandler(
      () => app.agentModule.createMcpServer(actor),
      { legacy: "stateless", responseMode: "json" }
    );
    return handler.fetch(req);
  }, { resource, challengeScopes: ["nanobooks:read", "nanobooks:write"] })(request);
  ```
  Se crea un `McpServer` nuevo por solicitud (stateless, respuesta JSON). `resource` = `new URL("/mcp", BETTER_AUTH_URL)` vía `getMcpOAuthConfig`.
- Definir herramientas desde un módulo: recibir `AgentToolRegistry` en `create(...)` y llamar a `registry.define({ name, description, scope: AGENT_SCOPES.read | AGENT_SCOPES.write, input: z.object({...}), handler: ({ actor, input }) => Promise<Result>, audit? })`; los errores propios se traducen con `registry.mapErrors(...)`. El `handler` delega en un caso de uso que autoriza el recurso (`Authorizer` + `Subject.of(actor.actorId)`).
- Descubrimiento OAuth (delegado a Better Auth): `src/pages/.well-known/oauth-protected-resource/[...resource].ts` y `src/pages/.well-known/oauth-authorization-server/[...issuer].ts` exportan `GET = app.authServerModule.authController`. Páginas de login y consentimiento: `/login` y `/consent` (`McpOAuthConfig`).
- OAuth/CIMD (configurado en `src/auth/server/infrastructure/better-auth/BetterAuth.ts`, no en este módulo): plugins `jwt()`, `mcp()` con scopes `nanobooks:read`, `nanobooks:write`, `offline_access` (access token 15 min, refresh 30 días, `refreshTokenReuseInterval: 0`) y `cimd()` con `metadataProfile: "mcp-2026-07-28"`. Solo se admiten como `client_id` los metadatos CIMD de Claude (`https://claude.ai/oauth/mcp-oauth-client-metadata`) y de Codex (`https://chatgpt.com/oauth/client.json`, `/oauth/<x>/client.json` o `/oauth/codex/<x>/client.json`, sin puerto, query ni fragmento), según `isAgentClientMetadataUrlAllowed`. Fuera de loopback el recurso MCP exige HTTPS.
- Claims requeridos del token (`readMcpActor`): `sub` (string), `client_id` (string) y `scope` (string separado por espacios); si falta alguno lanza `InvalidMcpActorClaimsError`.

### Conectar un agente en local (Codex / ChatGPT)
Caso de uso soportado en local: Codex por HTTP contra el servidor de desarrollo, con OAuth.

1. Prepara la base y arranca: `pnpm run database:migrate` y `pnpm run dev`. En `.env`, `BETTER_AUTH_URL=http://localhost:4322` (el mismo origen que usarás en el navegador).
2. Ten un usuario con el correo verificado (regístrate en `http://localhost:4322/login`). Sin `RESEND_API_KEY`, el enlace de verificación se imprime en la consola del servidor (`astro dev logs`).
3. Registra el servidor y entra con OAuth (CIMD) desde una terminal:

```powershell
codex mcp add nanobook-local --url http://localhost:4322/mcp
codex mcp login nanobook-local --oauth-client-registration CIMD --scopes nanobooks:read,nanobooks:write,offline_access
```

4. Se abre el navegador: inicia sesión en Nanobook y aprueba el consentimiento. Debe terminar con «Successfully logged in…» y `/mcp` en Codex mostrará `nanobook-local` conectado, con las diez herramientas.

Límites y problemas conocidos:
- El formulario «Agregar servidor MCP personalizado» de la app de escritorio rechaza `http://localhost…`; usa el CLI (arriba) o un túnel HTTPS (en ese caso `BETTER_AUTH_URL` debe ser la URL del túnel).
- Solo están permitidos los clientes de Codex (`chatgpt.com`) y de Claude.ai; Claude.ai necesita URL HTTPS pública. Otros clientes (Claude Code, etc.) no se aceptan hasta añadirlos en `McpOAuthConfig.ts`.
- `403 INVALID_ORIGIN`: `BETTER_AUTH_URL` no coincide con el origen usado.
- Tras cambiar `BETTER_AUTH_SECRET`, el login falla con «Failed to decrypt private key»: borra la tabla `jwks` de la base local.

## Dependencias
- **Depende de:** `shared` (`Result`, `db`, contrato `AgentToolRegistry`), `authorization` (`AccessDeniedError` y `AccessCheckFailedError` en `baseErrorMapper`), `auth` (solo en `pages/mcp.ts`: `requireMcpAuth`, `McpOAuthConfig`), `financial-content` (indirecto, vía el puerto `MarkdownBlockAdvisor` inyectado por `application`). No depende de `nanobooks` ni de `documents`.
- **Lo usan:** `application` (compone `AgentModule` y reparte `registry`), `nanobooks` y `documents` (solo conocen el contrato `AgentToolRegistry` de `shared`) y `pages/mcp.ts`.
- Acoplamientos a vigilar: `pages/mcp.ts` importa directamente de `agents/.../infrastructure/` (`readMcpActor`) y de `auth/.../infrastructure/better-auth/`; `baseErrorMapper` conoce los errores de `authorization`.

## Seguridad y autorización
- Capa 1, scopes: `McpToolRegistry` falla con `AgentScopeDeniedError` antes de ejecutar el `handler` si el token no incluye el scope de la herramienta (`nanobooks:read` o `nanobooks:write`).
- Capa 2, recurso: `authorizer.require({ subject: Subject.of(actorId), action: "read"|"write", resource: { type: "nanobook", id } })` lo hace el caso de uso de cada módulo (`ReadableNanobooks`, `ListDocumentsForActor`, `ReadDocumentForActor`, `LifeCycle`, `CreateDocument`, `UpdateDocument`); las políticas (`NanobookAccessPolicy`, `DocumentPasswordPolicy`) las registran `nanobooks`/`documents`. `agents` no autoriza recursos: solo exige el scope.
- `get_document` (`ReadDocumentForActor`) usa un `viewer` sin grants: un documento protegido por contraseña se trata como acceso prohibido (`challenge` -> `AccessDeniedError`).
- Los mensajes de error de acceso son fijos y un `not-found` no se distingue de un recurso inexistente (`baseErrorMapper`).
- Tokens de corta vida (15 min); autenticación verificada en cada solicitud; cada escritura exitosa deja `actorId`, `oauthClientId`, `toolName`, `nanobookId`, `documentId` y `requestId` (UUID) en `agent_operation_audit`. Las lecturas no se auditan.
- Protección de origen/CSRF del canje OAuth en el monolito: ver decisión enlazada.

## Pruebas
Junto al código: `boundary.test.ts`, `server/application/{blockNotes,registerAuthoringTools}.test.ts`, `server/infrastructure/mcp/{McpToolRegistry,McpToolResult,baseErrorMapper}.test.ts`, `agentToolsIntegration.test.ts` (las diez herramientas con `nanobooks` y `documents` reales sobre el registro) y `server/infrastructure/oauth/McpActorReader.test.ts`. Las herramientas de cada módulo se prueban en `nanobooks` (`registerNanobookAgentTools.test.ts`, `ReadableNanobooks.test.ts`) y `documents` (`registerDocumentAgentTools.test.ts`, `ListDocumentsForActor.test.ts`, `ReadDocumentForActor.test.ts`); relacionadas: `src/auth/server/infrastructure/better-auth/McpOAuthConfig.test.ts` y los tests de `src/pages/.well-known/**`.
Ejecutar: `pnpm exec vitest run src/agents`.

## Decisiones y límites conocidos
- Cada módulo posee sus herramientas y `agents` es agnóstico del negocio: añadir una herramienta no toca este módulo. El registro se llena al componer, antes de la primera solicitud; un nombre duplicado falla al arrancar.
- No hay eliminaciones ni auditoría de lecturas.
