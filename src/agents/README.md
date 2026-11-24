# Agentes

> Capacidades `RegisterTools` y `RegisterGuides` para que cualquier módulo exponga herramientas y guías de uso a los agentes y servidor MCP remoto (`POST /mcp`) con identidad OAuth delegada y auditoría de escrituras. Cada módulo define sus herramientas; `agents` las monta.

**Nivel:** Capa superior  ·  **Entornos:** server

## Qué hace
- Expone a los demás módulos dos capacidades, `RegisterTools.register(tool)` y `RegisterGuides.register(guide)`. La herramienta se describe con `AgentToolDefinition` (contrato de `shared/server/agents`): nombre, descripción, scope, esquema `zod`, `handler` y, opcionalmente, `format: "text"` y `audit`. `RegisterTools` es el propio puerto `ToolRegistrar` (`register(tool)`), que implementa `McpToolRegistry`: no hay un caso de uso intermedio.
- Las guías (`AgentGuideDefinition`: `topic`, `summary`, `content`) son texto de instrucciones de uso. `RegisterGuides` es la parte de registro (`register(guide)`) del puerto `GuideCatalog`, que implementa `InMemoryGuideCatalog` y que también lee (`list`, `find`); `GetGuide` entrega el contenido de un tema o, sin tema o con uno inexistente, el índice de temas. `AgentModule` publica `get_guide` (scope `nanobooks:read`) sobre ese catálogo: el agente carga las instrucciones según la tarea y no todas al iniciar la sesión.
- `AgentModule.create(authentication, audit?)` crea el registro y expone `registerTools: RegisterTools` y `registerGuides: RegisterGuides` (las capacidades que reciben `nanobooks`, `documents` y `financial-content` por composición) y `mcpEndpoint`, el `POST /mcp`. `authentication` es `{ auth, mcpResource }` (`McpAuthentication`, un puerto que define `agents` y que `AuthServerModule` cumple); `audit` solo se sustituye en pruebas. El endpoint monta todas las herramientas registradas en un `McpServer` nuevo por solicitud, con las instrucciones para el cliente (`NANOBOOK_MCP_INSTRUCTIONS`, breves: remiten a `get_guide`).
- Traduce el token OAuth verificado a un `AgentActor` (`actorId`, `oauthClientId`, `scopes`) con `readMcpActor`.
- No define herramientas ni guías de dominio (solo `get_guide`): la validación de bloques (`validate_markdown_blocks`) y la guía `markdown-blocks` las registra `rendering`; la guía de cada bloque financiero, `financial-content`; las guías `documents` y `nanobooks`, sus módulos. Los errores los traduce cada módulo en sus herramientas (`withToolErrors` y `AgentToolError`, de `shared`); un fallo no traducido se responde como 500 genérico. Por ahora no hay avisos añadidos a las respuestas de guardado.
- Exige dos controles: scope OAuth (`nanobooks:read` / `nanobooks:write`, en `McpToolRegistry`) y autorización por recurso (en el caso de uso de cada módulo, vía `Authorizer`).
- Audita en base de datos cada escritura correcta (`agent_operation_audit`).
- NO importa `documents` ni `nanobooks` (lo verifica `boundary.test.ts`); NO expone eliminaciones; NO gestiona OAuth/CIMD (lo hace `auth`); NO conoce los bloques financieros; NO puede superar contraseñas de documento.

## Cómo está construido
```text
src/agents/
  boundary.test.ts              # ningún archivo de producción importa documents/ ni nanobooks/
  server/
    application/
      dto.ts                    # AgentActor
      errors.ts                 # AgentScopeDeniedError
      GetGuide.ts               # caso de uso: contenido de un tema o índice de guías
      ports/                    # AgentAuditWriter, ToolRegistrar, GuideCatalog
    infrastructure/
      guides/                   # InMemoryGuideCatalog (implementa GuideCatalog)
      mcp/                      # createMcpEndpoint (McpAuthentication; el handler se crea una vez y el actor viaja por `authInfo`), McpToolRegistry, McpToolResult (toMcpToolResult, toMcpTextResult), nanobookMcpInstructions
      oauth/                    # McpActorReader (readMcpActor, InvalidMcpActorClaimsError)
      audit/                    # DrizzleAgentAuditWriter
      database/                 # DrizzleAgentAuditSchema (tabla agent_operation_audit)
    index.ts                    # AgentModule (compositor), tipos RegisterTools y RegisterGuides
```
Nota: este módulo usa `infrastructure/` (con "u"), distinto del `infraestructure/` de `profiles`; AGENTS.md admite ambas grafías.
- **Contrato (`shared/server/agents/AgentToolDefinition.ts`):** `AgentToolDefinition`, `AgentToolActor`, `AgentAuditTarget` y `AGENT_SCOPES`; es lo único que atraviesa la frontera entre módulos y `agents`. Una herramienta puede declarar `format: "text"` y `audit(input, value)` (destino `{ nanobookId, documentId? }`).
- **`McpToolRegistry`:** implementa `ToolRegistrar` con `register` (el nombre es único: un duplicado lanza) y `mount(server, actor)`. Al ejecutar comprueba el scope (si falta, responde 403 con `AgentScopeDeniedError`), llama al `handler`, audita si la herramienta declara `audit` y convierte el `Result` en resultado MCP: un fallo que sea un `AgentToolError` se entrega tal cual (`{ code, error }`) y cualquier otro es un 500 genérico sin detalle interno.
- **Puertos:** `ToolRegistrar.register(tool)` (adaptador `McpToolRegistry`), `GuideCatalog.register(guide)/list()/find(topic)` (adaptador `InMemoryGuideCatalog`) y `AgentAuditWriter.write(entry)` (adaptador `DrizzleAgentAuditWriter`).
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
| `get_guide` | `agents` | `topic?` | `nanobooks:read` | no aplica; devuelve el texto de la guía registrada con `registerGuides` o, sin tema, el índice |
| `validate_markdown_blocks` | `rendering` | `content` | `nanobooks:read` | no aplica; devuelve `{ valid, issues }` |

`create_document` y `update_document` guardan siempre; `author` por defecto es `actor.actorId`.

## Cómo se usa
- Punto de entrada: `server/index.ts` exporta `AgentModule`, los tipos `RegisterTools` y `RegisterGuides` (lo que un módulo importa para recibir cada capacidad), `McpAuthentication`, `AgentScopeDeniedError` y el tipo `AgentActor`. `Application.create()` lo compone **antes** de los módulos que registran herramientas: `AgentModule.create(authServerModule)`, luego `RenderingModule.create(eventBus, agentModule.registerTools, agentModule.registerGuides)` (registra `validate_markdown_blocks` y la guía `markdown-blocks`), `FinancialContentServerModule.create(blocks, agentModule.registerGuides)` y `NanobookModule.create(eventBus, authorization, agentModule.registerTools, agentModule.registerGuides)`, que se lo entrega a `DocumentModule.create(...)`. Cada módulo registra lo suyo al componerse; `Application` no llama a funciones de registro.
- Endpoint `src/pages/mcp.ts` (`prerender = false`, solo `POST`): adaptador de una línea que delega en `app.agentModule.mcpEndpoint(request)`. La lógica vive en `infrastructure/mcp/createMcpEndpoint.ts`, que `AgentModule.create` configura con `authentication.auth` y `authentication.mcpResource`: `requireMcpAuth` verifica el token (desafío con los scopes `nanobooks:read` y `nanobooks:write`), `readMcpActor(claims)` obtiene el actor y `createMcpHandler` atiende con un `McpServer` nuevo por solicitud (stateless, respuesta JSON). `mcpResource` = `new URL("/mcp", BETTER_AUTH_URL)`, que `auth` expone como `authServerModule.mcpResource`.
- Definir herramientas desde un módulo: recibir `RegisterTools` (`import type { RegisterTools } from "../../agents/server"`) en `create(...)` y llamar a `tools.register({ name, description, scope: AGENT_SCOPES.read | AGENT_SCOPES.write, input: z.object({...}), handler: ({ actor, input }) => Promise<Result>, audit? })`. El `handler` delega en un caso de uso que autoriza el recurso (`Authorizer` + `Subject.of(actor.actorId)`).
- Definir una guía desde un módulo: recibir `RegisterGuides` (`import type { RegisterGuides } from "../../agents/server"`) y llamar a `guides.register({ topic, summary, content })`; `summary` es una línea que dice cuándo leerla (aparece en el índice de `get_guide`) y `content` es Markdown. Un tema repetido lanza al registrar.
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
- El formulario «Agregar servidor MCP personalizado» de la app de escritorio rechaza `http://localhost…`; usa el CLI (arriba), HTTPS local (siguiente apartado) o un túnel HTTPS (en ese caso `BETTER_AUTH_URL` debe ser la URL del túnel).
- Solo están permitidos los clientes de Codex (`chatgpt.com`) y de Claude.ai; Claude.ai necesita URL HTTPS pública. Otros clientes (Claude Code, etc.) no se aceptan hasta añadirlos en `McpOAuthConfig.ts`.
- `403 INVALID_ORIGIN`: `BETTER_AUTH_URL` no coincide con el origen usado.
- Tras cambiar `BETTER_AUTH_SECRET`, el login falla con «Failed to decrypt private key»: borra la tabla `jwks` de la base local.

### HTTPS local (clientes que exigen HTTPS)
`pnpm dev:https` sirve el dev server en `https://localhost:4322` con un certificado de confianza de [mkcert](https://github.com/FiloSottile/mkcert) y fuerza `BETTER_AUTH_URL=https://localhost:4322` (sin tocar tu `.env`). El recurso MCP queda en `https://localhost:4322/mcp`; `McpOAuthConfig` ya lo acepta por ser loopback.

```powershell
mkcert -install
New-Item -ItemType Directory -Force certs
mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 ::1
pnpm dev:https
```

`certs/` está en `.gitignore`. Abre la app siempre por `https://localhost:4322` (si no, `403 INVALID_ORIGIN`) y usa esa URL en el cliente. Si el cliente no usa el almacén de certificados del sistema, apunta `NODE_EXTRA_CA_CERTS` al `rootCA.pem` de `mkcert -CAROOT`.

## Dependencias
- **Depende de:** `shared` (`Result`, `db`, contrato `AgentToolDefinition`), `@better-auth/mcp` (`requireMcpAuth`, en `createMcpEndpoint`; el verificador y el `resource` llegan por `McpAuthentication`, así que `agents` no importa `auth`). No depende de `nanobooks` ni de `documents`.
- **Lo usan:** `application` (compone `AgentModule` y reparte `registerTools` y `registerGuides`), `nanobooks`, `documents` y `financial-content` (solo importan los tipos `RegisterTools` y `RegisterGuides`, y los contratos `AgentToolDefinition` y `AgentGuideDefinition` de `shared`) y `pages/mcp.ts` (que solo llama a `app.agentModule.mcpEndpoint`).

## Seguridad y autorización
- Capa 1, scopes: `McpToolRegistry` responde 403 (`AgentScopeDeniedError`) sin ejecutar el `handler` si el token no incluye el scope de la herramienta (`nanobooks:read` o `nanobooks:write`).
- Capa 2, recurso: `authorizer.require({ subject: Subject.of(actorId), action: "read"|"write", resource: { type: "nanobook", id } })` lo hace el caso de uso de cada módulo (`ReadableNanobooks`, `ListDocumentsForActor`, `ReadDocumentForActor`, `LifeCycle`, `CreateDocument`, `UpdateDocument`); las políticas (`NanobookAccessPolicy`, `DocumentPasswordPolicy`) las registran `nanobooks`/`documents`. `agents` no autoriza recursos: solo exige el scope.
- `get_document` (`ReadDocumentForActor`) usa un `viewer` sin grants: un documento protegido por contraseña se trata como acceso prohibido (`challenge` -> `AccessDeniedError`).
- Un fallo del `handler` que no sea un `AgentToolError` se responde como 500 genérico, sin detalle interno. `agents` no conoce los errores de ningún módulo: cada uno los traduce con `withToolErrors(tools, traductor)` al registrar sus herramientas, y los errores de acceso los aporta `accessToolError` de `authorization`.
- Tokens de corta vida (15 min); autenticación verificada en cada solicitud; cada escritura exitosa deja `actorId`, `oauthClientId`, `toolName`, `nanobookId`, `documentId` y `requestId` (UUID) en `agent_operation_audit`. Las lecturas no se auditan.
- Protección de origen/CSRF del canje OAuth en el monolito: ver decisión enlazada.

## Pruebas
Junto al código: `boundary.test.ts`, `server/application/{RegisterTools,RegisterGuides,GetGuide}.test.ts`, `server/infrastructure/guides/InMemoryGuideCatalog.test.ts`, `server/infrastructure/mcp/{createMcpEndpoint,McpToolRegistry,McpToolResult}.test.ts`, `agentToolsIntegration.test.ts` (las diez herramientas con `nanobooks` y `documents` reales, a través de `AgentModule.mcpEndpoint`) y `server/infrastructure/oauth/McpActorReader.test.ts`. Las herramientas de cada módulo se prueban en `nanobooks` (`registerNanobookAgentTools.test.ts`, `ReadableNanobooks.test.ts`) y `documents` (`registerDocumentAgentTools.test.ts`, `ListDocumentsForActor.test.ts`, `ReadDocumentForActor.test.ts`); relacionadas: `src/auth/server/infrastructure/better-auth/McpOAuthConfig.test.ts` y los tests de `src/pages/.well-known/**`.
Ejecutar: `pnpm exec vitest run src/agents`.

## Decisiones y límites conocidos
- Cada módulo posee sus herramientas y `agents` es agnóstico del negocio: añadir una herramienta no toca este módulo. Las herramientas se registran al componer, antes de la primera solicitud; un nombre duplicado falla al arrancar. Pendientes: los avisos añadidos a las respuestas de guardado (sus implementaciones anteriores se eliminaron y quedan en el historial de git).
- No hay eliminaciones ni auditoría de lecturas.
