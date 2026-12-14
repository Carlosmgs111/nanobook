# Theme

> Dueño de la apariencia de Nanobook: catálogo de temas oficiales, temas personalizados por usuario, resolución y compilación a variables CSS, contrato visual `--theme-*` y editor de temas.

**Nivel:** Capa superior  ·  **Entornos:** browser / server / shared

## Qué hace
- Define el único tema incluido, `default`, en `shared/OfficialThemeCatalog.ts`; cualquier otro id oficial (incluidos los de temas retirados como `classic` o `monocromo`) se lee como `default`.
- Gestiona temas personalizados por usuario: crear, listar, leer y actualizar (`Theme`, `CreateTheme`, `UpdateTheme`, `ListThemes`, `GetTheme`). Solo se guardan los tokens que el usuario cambió sobre un tema base oficial.
- Valida los tokens (`validateThemeTokens`): colores `#rrggbb`, tipografía, forma, layout y decoración con valores de un conjunto cerrado; rechaza campos no permitidos. Migra el campo heredado `decoration.pagePattern` a `decoration.pattern`.
- Resuelve la referencia de tema de un nanobook (`ResolveTheme`) a variables `--theme-light-*` / `--theme-dark-*` y las compila (`CompileTheme`) en una hoja CSS determinista.
- Valida y asigna la referencia de tema a un nanobook (`AssignNanobookTheme`), delegando la escritura en una función inyectada.
- Provee el contrato visual (`browser/ui/styles/contract.css`), la reaplicación del tema tras navegación de `ClientRouter` y el botón de modo claro/oscuro.
- NO persiste ni autoriza la asignación al nanobook (eso es de `nanobooks`), no importa módulos de negocio desde el código de producción, no admite CSS arbitrario, borrado de temas ni historial.

## Cómo está construido
```text
src/theme/
  markdown/                     # Paquetes de estilo del Markdown: una carpeta por variante (`default` completo, `blueprint` parcial, `blueprint-signal` solo tema) con un archivo por elemento (text, heading, link, list, hr, quote, code, table, task, details, callout). `units.ts` es el índice (tokens y ganchos por elemento), `themePack.ts` la forma de un paquete con tema (`theme.ts`, con `extends`), `page.css` el contenedor `.prose` e `index.css` los importa
  shared/                       # Puro, usable en browser y server
    OfficialThemeCatalog.ts     # Catálogo: compone la cadena de paquetes (default → blueprint → blueprint-signal); un id desconocido resuelve a `default`
    ThemePresets.ts             # Valores concretos de presets (patrón, esquinas, sombra, densidad, ritmo, portada)
    ThemeCss.ts                 # serializeThemeCss: variables -> ":root[data-theme-key]{...}" ordenado
  server/
    index.ts                    # ThemeModule (compositor)
    domain/                     # Theme, ThemeTokens, errors, ports/ThemeRepository
    application/                # Casos de uso, DTOs (dto/ThemeDtos.ts), ownership.ts, ColorModePreference.ts
    infraestructure/
      repository/               # DrizzleThemeRepository, InMemoryThemeRepository
      database/                 # DrizzleThemeSchema.ts (tabla `theme`)
      rest/                     # ThemeCollectionController, ThemeItemController, AssignNanobookThemeController, responses.ts
  browser/
    infrastructure/HttpThemeApi.ts      # Cliente fetch de /api/themes
    ui/ThemeNavigationController.ts     # Reinstala la hoja del tema tras navegar
    ui/components/ColorModeToggle.astro
    ui/styles/base.css                  # Base global (selección y foco) en la capa nb-theme
    ui/styles/utilities.css             # Utilidades del tema que usan varios módulos (`.tech-label`)
    ui/styles/contract.css              # Selecciona paleta activa y deriva roles semánticos del núcleo (`--theme-*`); los roles de un solo módulo no viven aquí: los declara su dueño como `--nb-<idModulo>-*` (`navigation`, `rendering`)
```
- **Dominio:** `Theme` (id, ownerId, nombre <= 80, `baseThemeId`, tokens validados; `Theme.create` devuelve `Result`), `ThemeTokens` y errores `InvalidThemeError` / `ThemeRepositoryError`.
- **Aplicación:** `ResolveTheme`, `CompileTheme`, `GetAssignableTheme`, `AssignNanobookTheme`, `CreateTheme`, `UpdateTheme`, `ListThemes` (antepone los 6 oficiales con `editable: false`), `GetTheme`, `findOwned` (distingue `ThemeNotFoundError` de `ThemeAccessDeniedError`) y `normalizeColorModePreference` (todo valor distinto de `light`/`dark` -> `light`).
- **Puertos:** `ThemeRepository` (`create`, `update`, `findById`, `findByOwner`, `listByOwner`) -> `DrizzleThemeRepository` (SQLite, tokens en `tokens_json`) y `InMemoryThemeRepository`. `NanobookThemeWriter` (definido en `AssignNanobookTheme.ts`) lo implementa `NanobookModule.setNanobookTheme`, inyectado por `Application`.
- **Contrato compartido:** `ThemeReference` / `isThemeReference` viven en `src/shared/theme/ThemeReference.ts` (`{kind:"official", id}` | `{kind:"custom", id}`), para que `nanobooks` no importe `theme`.
- **Eventos:** no emite ni consume.
- **Persistencia:** tabla `theme` (`id`, `owner_id`, `name`, `base_theme_id`, `tokens_json`, `created_at`, `updated_at`; índice por propietario) vía `shared/infrastructure/database/drizzleDatabase`. Cookie `nanobook-color-mode` para el modo de color (la lee SSR en los layouts y la escribe `ColorModeToggle`).
- **Librerías:** `drizzle-orm` (sqlite-core), `astro` (APIRoute). Sin dependencias específicas adicionales.

Flujo de aplicación: `ResolveTheme.execute(ref)` superpone los tokens del tema (si es `custom`) sobre el base oficial y prefija las claves -> `AppliedTheme {key, baseId, lightVariables, darkVariables}` -> `CompileTheme.execute` -> `ThemeInstallation {key, baseId, variables, cssText}` -> el layout lo escribe en `<style data-nanobook-theme>` y en `<meta data-theme-state>`. `contract.css` mapea `--theme-light-*` a `--theme-*` según `html[data-color-mode]`.

## Cómo se usa
- Punto de entrada: `src/theme/server/index.ts` exporta `ThemeModule` (`ThemeModule.create(routeProtector, nanobookThemeWriter)`), los tipos `AppliedTheme`, `ThemeReference`, `ThemeInstallation`, `PageTheme` y `PageThemeRequest`, y `normalizeColorModePreference` y `COLOR_MODE_COOKIE`. `src/application/server/Application.ts` lo compone con `routeProtector` y `nanobookModule.setNanobookTheme`. Expone: `resolveTheme`, `compileTheme`, `resolvePageTheme`, `getAssignableTheme`, `createTheme`, `updateTheme`, `listThemes`, `getTheme`, `collectionRoutes`, `itemRoutes`, `assignNanobookThemeRoute`.
- Ejemplo (`Layout.astro`; las páginas pasan solo la referencia con `theme={nanobook.getSettings().theme}`). `resolvePageTheme` es el caso de uso único: el tema que trae la ruta o el oficial indicado, compilado, más el modo de color de la cookie:
```ts
const { theme, installation, colorModePreference } = await app.themeModule.resolvePageTheme.execute({
  supplied: suppliedTheme,
  colorMode: Astro.cookies.get(COLOR_MODE_COOKIE)?.value,
});
// <ThemeHead> escribe <style data-nanobook-theme is:inline set:html={installation.cssText}></style>
```
- `theme/browser/ui/ThemeHead.astro` y `LayerOrder.astro` son los componentes que `Layout` y `LandingLayout` ponen en el `<head>`; `LayerOrder` va primero porque el navegador ordena las capas por su primera aparición.
- Referencia de tema por defecto (sin referencia o id oficial desconocido): `default`. `LandingLayout` usa siempre `default`.
- Endpoints (adaptadores finos en `src/pages/api`, todos `prerender = false` y protegidos con `routeProtector.protect(...)`; devuelven 401 sin `locals.currentUserId`):

| Ruta | Método | Función |
| --- | --- | --- |
| `/api/themes` | GET | Lista oficiales + propios del usuario |
| `/api/themes` | POST | Crea (`name`, `baseThemeId`, `tokens` solamente) -> 201 |
| `/api/themes/[themeId]` | GET / PATCH | Lee / actualiza (`name`, `tokens`) un tema propio |
| `/api/nanobooks/[nanobookId]/theme` | POST | Asigna `{ reference }` -> 204 |

- Páginas: ninguna; el editor de temas se retiró y se rehará sobre el módulo (ver `estilos-v1` para el anterior).
- Cliente: `new HttpThemeApi().list/get/create/update`. `ThemeNavigationController` se instala con `ThemeClientScripts.astro`, que `theme` aporta al layout como `page-script` (`server/layoutContributions.ts`), igual que el `ColorModeToggle` en el menú «Vista».

## Dependencias
- **Depende de:** `shared/` (`Result`, `drizzleDatabase`, `RouteProtector`, `theme/ThemeReference`); `authorization/server` solo en `AssignNanobookThemeController` para `AccessDeniedError`, `AccessCheckFailedError` y `accessErrorResponse`; `auth/shared/AuthSession` (tipo); `shared/styles` y `shared/icons`.
- **Lo usan:** `layouts` (`Layout`, `LandingLayout`) para resolver, compilar e instalar el tema, y sus aportes (`ColorModeToggle`, `ThemeClientScripts`) mediante el registro de `layouts/contributions`; `documents/browser/ui/pages/{DocumentPage,EditPage,NewPage,PreviewPage}.astro` pasan a `Layout` la referencia del tema del nanobook; `nanobooks` (`NanobookCard.astro`, valida `isThemeReference`); `application/server` (composición); `shared/styles/global.css` importa `contract.css`.
- Acoplamientos a vigilar: (1) `Layout` importa `ColorModeToggle` y `ThemeNavigationController` de `theme` (dependencia circular a nivel de carpetas, aceptada para componentes de presentación); (2) las pruebas `AssignNanobookTheme.test.ts` y `AssignNanobookThemeController.test.ts` importan `nanobooks/` y `authorization/` (el código de producción no importa `nanobooks`); (3) `theme/` tiene un entorno `shared/` que AGENTS.md no lista para este módulo.

## Seguridad y autorización
- Los endpoints `/api/themes*` y `/api/nanobooks/[id]/theme` se envuelven con `RouteProtector.protect`. Los controladores exigen `locals.currentUserId` (401 si falta).
- La propiedad de los temas personalizados se comprueba en el caso de uso con `findOwned` (404 si no existe, 403 si es de otro usuario); no usa `Authorizer` ni registra una `Policy` en `Authorization`.
- La asignación a un nanobook valida la referencia (`GetAssignableTheme`: el oficial debe existir, el personalizado debe pertenecer al usuario) y delega la escritura en `NanobookModule.setNanobookTheme`; la autorización de escritura del nanobook es responsabilidad de `nanobooks` (el controlador traduce `AccessDeniedError` / `AccessCheckFailedError` con `accessErrorResponse`).
- Los tokens se validan contra listas cerradas; no se acepta CSS libre. `ResolveTheme` no reaplica comprobación de propiedad al renderizar (`findById`), por lo que un nanobook público muestra el tema personalizado asignado.

## Pruebas
Junto al código que verifican (dominio, `application/`, `infraestructure/rest`, `infraestructure/repository`, `shared/`, `browser/`). Ejecutar con `npx vitest run src/theme` (incluye `themeStyles.test.ts` sobre el contrato CSS, `ThemeNavigationController.test.ts`, `DrizzleThemeRepository.test.ts` y presets). `npm test` ejecuta además la configuración de Astro (`vitest.astro.config.ts`).

## Decisiones y límites conocidos
- Comportamiento: un tema personalizado ausente cae a `default` (`ResolveTheme` y `OfficialThemeCatalog.get`); la tabla es `theme`. Pendiente: `AssignNanobookThemeController` conserva `console.log` de depuración. Sin borrado de temas, historial ni recursos de imagen.

## Estado y pendientes
Cerrado: contrato de tokens `--theme-*` (el núcleo) y `--nb-<módulo>-*` (de cada módulo, con su dueño en `tokenContract.test.ts`); todo el CSS dentro de capas `nb-*`; el Markdown como unidades por elemento en paquetes; temas oficiales `default`, `blueprint` y `blueprint-signal`; elección de variante por unidad desde los datos del tema; hojas compartidas movidas a su dueño (`hatch.css` se eliminó por no tener consumidores).

`--theme-cover-radius` y `--theme-cover-spine-width` se quedan en el núcleo: los leen tres módulos (`navigation`, `application`, `auth`) y son la forma de portada que un tema propio puede fijar (`shape.cover`).

Pendiente, sin bloquear:
- **Id de módulo explícito:** el mapa de dueños de `tokenContract.test.ts` es provisional (`navigation`, `layouts`); falta el campo en el registro de módulos y dónde se valida su unicidad.
- **Variantes apilables:** hoy un elemento admite una sola variante. Una lista (`data-md-code="a b"`, con selectores `~=`) se difirió hasta que exista una forma extra real que lo justifique.
- **Editor de temas nuevo** y exponer la elección de variantes en la interfaz (la API de temas propios ya acepta `markdown`).
- **`blueprint`, sin verificar en pantalla:** avisos, `details` y reglas horizontales.
- **`default`, decisiones visuales:** `h1` de 36px, `pre` de ~12px y listas con fondo (ajustables dentro de cada unidad).
- **Composición de la interfaz:** la sidebar deriva de `page-bg` con una mezcla fija; si más temas necesitan profundidad, el contrato debería ofrecer niveles de superficie con nombre (página, panel, hoja, raised) y los componentes pedirlos.
- **Marcas de esquina y barras de etiqueta** de las referencias de `blueprint`: trabajo de componentes, no de color.
