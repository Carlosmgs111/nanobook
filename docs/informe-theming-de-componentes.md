# Informe: identidad visual automática y reglas propias por componente

Fecha: 2026-12-10 · Alcance: análisis, sin cambios de código.

## 1. Qué se quiere lograr

1. Todo componente registrado (cuerpo del documento y layout) hereda la identidad visual del tema **sin trabajo extra**.
2. Un componente puede **imponer reglas propias** (su densidad, su paleta de estados, su forma) sin romper el tema.

Son dos fuerzas opuestas. Todos los sistemas reales las resuelven con una **cascada de decisión**: tema global → defecto del componente → override del consumidor, y difieren en *dónde* se fija cada nivel y *quién gana*.

## 2. Estado actual del proyecto (lo que ya hay)

- `theme` compila un `AppliedTheme` a variables `--theme-light-*` / `--theme-dark-*` y lo instala en `<style data-nanobook-theme>` (`ThemeHead.astro`).
- `contract.css` elige la paleta activa (`html[data-color-mode]`) y deriva **roles semánticos** `--theme-*` (`--theme-surface-bg`, `--theme-accent`, `--theme-navigation-*`, `--theme-content-*`…). Es decir: ya existe **primitivo → semántico**.
- Los componentes consumen `var(--theme-*)` directamente: `TocNav`, `TocToggle`, `financial-content.css`, `component-blocks.css`.
- Resultado práctico: la herencia automática **ya funciona** si el componente usa solo `--theme-*`.

Huecos observados:

| Hueco | Evidencia |
|---|---|
| No hay capa de **tokens de componente**: cada componente escribe su CSS contra tokens globales; para «imponer» algo escribe valores sueltos | `.financial-block`, `TocNav` leen `--theme-*` directo |
| Nada impide que un componente use colores fijos o ignore el tema | `spreadsheets.css` mezcla `--theme-*` con otros valores (14 coincidencias de color/variable; revisar cuáles son literales) |
| Bloque de «compatibilidad» (`--layer-*`, `--pre-bg`, `--glow-color`…) mantiene un segundo vocabulario | final de `contract.css` |
| Sin orden de cascada declarado: el ganador entre estilos del tema, del componente y del usuario depende de especificidad y orden de carga | no hay `@layer` en los estilos revisados |
| Un módulo nuevo no sabe qué tokens existen ni cuáles debe usar (no hay lista pública/guía) | solo `contract.css` como documentación |
| El tema no puede ofrecer reglas **por componente** (p. ej. «las tablas, redondeadas») | `ThemeTokens` es un conjunto cerrado global |

### 2.1 Cómo funciona hoy `theme` (APIs nativas)

El módulo se apoya casi por completo en CSS y DOM nativos; no usa librería de theming ni CSS-in-JS.

**Servidor**
1. `ResolveTheme` superpone los tokens del tema (oficial o personalizado) sobre el tema base y los convierte en variables con prefijo de modo: `--theme-light-accent`, `--theme-dark-accent`. Los valores salen de un conjunto cerrado (`ThemePresets.ts`, p. ej. `radius: "soft"` → `5px`).
2. `CompileTheme` junta claro y oscuro; `serializeThemeCss` las ordena y escribe una sola regla determinista: `:root[data-theme-key]{--theme-light-…:…;}`.
3. `ThemeHead.astro` la inyecta como `<style data-nanobook-theme>` y deja un `<meta data-theme-state>` con las variables en JSON.

**CSS**
- `contract.css` elige la paleta con `:root[data-color-mode="dark"]`, que reasigna `--theme-*` desde `--theme-dark-*`. Los componentes solo leen `--theme-*`.
- Los roles derivados (hover, bordes suaves, fondo de código) se calculan con `color-mix()`, así que un tema que solo cambia el acento recalcula sus derivados.
- Patrones, esquinas y sombras son valores CSS completos (`linear-gradient`, `box-shadow`) guardados en variables.

**Navegador**
- `ColorModeToggle` cambia `documentElement.dataset.colorMode` y escribe la cookie `nanobook-color-mode` con `document.cookie`; el servidor la lee en la siguiente carga.
- Con `ClientRouter` de Astro, `ThemeNavigationController` reescribe el `<style data-nanobook-theme>` y los `data-theme*` del `<html>` leyendo el `<meta>`.
- `/themes` previsualiza cambiando variables en un contenedor y calcula contraste WCAG en cliente (`ThemeContrast`).

**No usa** (búsqueda en `src`, sin tests): `prefers-color-scheme`, `matchMedia`, `light-dark()`, `color-scheme`, `@layer`, `@property`. Consecuencias: el modo solo sale de la cookie (por defecto claro, no sigue al sistema) y no hay orden de cascada declarado.

**Coste de un token nuevo:** hay que tocar el catálogo, `ResolveTheme`, el validador y los dos bloques de `contract.css`.

### 2.2 Qué hace `@layer` y por qué importa aquí

Sin capas, cuando dos reglas pisan la misma propiedad gana el selector más específico y, si empatan, la que carga después. Ejemplo: el tema fija `border-radius: 14px` en los paneles y `.financial-block` trae `border-radius: 0`; el resultado depende de selectores y orden de archivos, y se corrige subiendo especificidad o con `!important`.

Con capas se declara el orden una vez:

```css
@layer theme, components, overrides;

@layer components { .financial-block { border-radius: 0; } }
@layer overrides  { .financial-block { border-radius: 14px; } } /* gana siempre */
```

La capa declarada más tarde gana a la anterior sin importar la especificidad; el CSS sin capa gana a todas. Para nanobook darían un contrato explícito: `theme` (defectos del tema) < `components` (lo que cada módulo impone) < `overrides` (usuario/nanobook).

Cautelas: probar en el navegador cómo se ordenan las capas con los `<style>` con ámbito de Astro (el README ya advierte de problemas con `@variant` y `:global`), y recordar que las capas ordenan declaraciones de propiedades, no cambian cómo se heredan las variables `--theme-*`.

### 2.3 Cómo llega el tema a los módulos cargados bajo demanda

El tema no se «empuja» a los módulos: se hereda por cascada. No hay ningún paso de carga que lo aplique.

1. **El tema vive en el documento.** `Layout` / `LandingLayout` instalan una vez `<style data-nanobook-theme>` en `:root`; sus variables llegan a cualquier elemento de la página. `contract.css` reasigna `--theme-*` según `data-color-mode`.
2. **Los módulos solo leen variables.** Hay dos cargas bajo demanda: las piezas de layout (`loadLayoutPiece`, `import.meta.glob("/src/*/browser/components/*/*.astro")`, al primer uso) y los bloques de documento (`BlockHost.astro` → `loadBlockComponent`, mismo glob). Ambos se renderizan en servidor dentro de una página ya tematizada; no reciben el tema por props ni lo importan. Su CSS usa `var(--theme-*)` (p. ej. `TocNav`, `TocToggle`).
3. **Dos rutas para el CSS del componente:**

| Ruta | Dónde vive | Cuándo llega a la página |
|---|---|---|
| `<style>` dentro del `.astro` | El propio componente | Astro lo incluye cuando el componente se renderiza (por verificar en el HTML generado) |
| Hoja de módulo (`financial-content.css`, `spreadsheets.css`, `component-blocks.css`) | `shared/styles/global.css` las importa con `@import` | Siempre, en todas las páginas, aparezca o no el bloque |

4. **Navegación sin recarga.** `ThemeNavigationController` reescribe `<style data-nanobook-theme>` y los `data-theme*` del `<html>`; los componentes que lleguen después heredan el tema nuevo sin hacer nada.

Consecuencias:
- La identidad automática funciona **por convención**: si el CSS usa `--theme-*`, hereda. Nada lo obliga (`themeStyles.test.ts` solo bloquea `@variant`, no colores literales).
- Un módulo cargado tarde no puede declarar tokens en un lugar que el tema conozca; solo en su propio CSS, sin contrato ni orden de cascada.
- **Acoplamiento a corregir:** `global.css` importa CSS de `financial-content`, `spreadsheets` y `rendering`. Eso contradice que los módulos sean opcionales: quitar uno obliga a editar `global.css`. Importar la hoja desde el `.astro` del bloque (que Astro incluye solo si el bloque se pinta) lo resolvería sin tocar `theme`.

Limitación: lo anterior sale de leer el código; no se ejecutó la app ni se inspeccionó el HTML generado.

## 3. Cómo lo resuelven otros

### 3.1 Obsidian — vocabulario global único, plugins obligados a usarlo
Los plugins deben estilar sus elementos con las variables nativas (`--background-secondary`, `--size-*`) para verse nativos y compatibles con cualquier tema comunitario; los temas sobreescriben variables en `body`, `.theme-light`, `.theme-dark`. Más de 400 variables, listadas en `app.css`.
- Fortaleza: máxima automaticidad; los plugins (equivalentes a tus módulos opcionales) heredan sin conocer el tema.
- Debilidad: sin tokens por componente; la lista de variables crece sin control y la documentación se queda atrás.
- Es, casi exactamente, **tu modelo actual**.

### 3.2 Docusaurus / Infima y Starlight — variables globales + capas + swizzling
Se tematiza sobrescribiendo variables CSS (Infima, `props.css` de Starlight; modo oscuro con selector por atributo). Starlight puso sus estilos en **cascade layers** nombradas, de modo que el CSS del usuario gana sin pelear especificidad y se puede intercalar capas propias (`@layer reset, starlight, overrides`). Para cambios estructurales, Docusaurus ofrece *swizzling* (reemplazar el componente).
- Fortaleza: contrato claro de precedencia (capas) y salida de emergencia estructural.
- Debilidad: swizzling duplica código y rompe en actualizaciones.

### 3.3 WordPress `theme.json` — declarativo, con nivel global, elemento y bloque
Un solo archivo con `settings` y `styles` en tres niveles: raíz, elementos (`h1`, `link`) y **bloques** (`styles.blocks["core/button"]`), más *variaciones* de estilo por bloque (6.6) y CSS por bloque (6.2). Precedencia: valores de usuario > theme.json > defectos del bloque. Es el caso más parecido a «tema registra reglas por componente registrado».
- Fortaleza: el tema puede decir algo específico de cada componente de forma **validable y editable en UI**; el sistema compila a CSS.
- Debilidad: esquema grande y versionado; el componente debe declarar qué partes son estilables (`supports`).

### 3.4 Design systems (Material 3, Polaris, Atlassian, Carbon…) — tokens en tres niveles
Primitivos (`blue-500`) → semánticos (`color-action-primary`) → **de componente** (`button-bg`, que por defecto apunta al semántico). Material Web: cada token de componente apunta a un token de sistema, y en web son variables CSS acotadas por selector. Un componente «impone» su regla redefiniendo **su** token, no tocando el global. Algunas guías advierten que la tercera capa solo compensa pasado cierto número de componentes (<30: dos niveles bastan) y que cuesta mantenimiento.
- Fortaleza: override con contrato explícito y estable; el tema puede retocar un componente sin CSS libre.
- Debilidad: más variables; hay que decidir cuáles se exponen.

### 3.5 Web Components / Shadow DOM — `::part` y propiedades heredadas
Las custom properties atraviesan el shadow DOM y son el canal principal; `::part()` expone elementos concretos, pero la especificación reconoce que sin él haría falta «una propiedad por cada propiedad CSS».
- Fortaleza: aislamiento real.
- Debilidad: no aplica a Astro SSR con CSS compartido; añade fricción. Descartable aquí.

### 3.6 CSS moderno sin shadow DOM — `@layer`, `@scope`, container style queries
`@layer` fija el orden tema < componente < usuario sin guerras de especificidad. `@scope` acota estilos de un componente a su raíz (y excluye anidados). Las *style queries* (`@container style(--density: compact)`) permiten ramificar según una variable, pero no son seguras para estados críticos si faltara soporte.
- Fortaleza: nativo, sin dependencias, encaja con Astro (estilos con ámbito) y Tailwind.
- Debilidad: es mecanismo, no política; hay que definir la convención.

## 4. Alternativas viables para nanobook

| # | Alternativa | Qué cambia | Auto-herencia | Reglas propias del componente | Coste | Riesgo |
|---|---|---|---|---|---|---|
| A | **Consolidar lo actual** (modelo Obsidian): contrato `--theme-*` único + guía + prueba que prohíba literales de color/forma en estilos de módulos | Solo disciplina y tests | Alta | Solo con CSS local propio (sin contrato) | Bajo | Los componentes divergen; «imponer» se vuelve ad hoc |
| B | **A + capas de cascada** (`@layer theme, components, overrides`) | Declarar orden en `global.css`; cada módulo envuelve su CSS en `@layer components` | Alta | El tema/usuario puede ganar sin `!important` | Bajo–medio | Estilos Astro con ámbito y `@layer` requieren probar el orden real |
| C | **Tokens de componente en cascada** (modelo Material/Polaris): cada componente declara `--toc-bg: var(--theme-surface-bg)` en su raíz y solo usa esos | Cada componente publica su pequeña API de tokens con defecto semántico | Alta (por defecto) | **Contrato explícito**: el componente fija su valor, el tema o el nanobook puede retocarlo | Medio | Proliferación de variables si se aplica a todo |
| D | **theme.json por componente** (modelo WordPress): el tema (y el editor `/themes`) admite una sección `components.<nombre>` validada contra un esquema que cada módulo registra | Extiende `ThemeTokens`/`ThemeCss`; el registro de componentes aporta su esquema y sus tokens | Alta | El componente declara qué es personalizable; el tema lo valida; el usuario lo edita en UI | Alto | Esquema y migraciones; hay que mantener el «conjunto cerrado» sin CSS libre |
| E | Swizzling / reemplazo de componente por tema | Un tema trae su propio componente | — | Total | Alto | Duplicación, rompe seguridad (sin CSS arbitrario hoy) y la política de módulos opcionales |
| F | Shadow DOM + `::part` | Encapsular | Media | Total | Alto | Fricción con SSR/Tailwind/Markdown; descartable |

## 5. Recomendación

**B + C, con D como destino a medio plazo, no ahora.**

1. **Mantener el contrato semántico actual** (ya es el nivel 2 de los design systems) y congelar su vocabulario: lista pública de tokens estables; el bloque «compatibilidad» marcado con fecha de retiro.
2. **Declarar el orden de cascada** (`@layer theme, components, overrides`). Es lo que da sentido a «el componente puede imponer sus reglas»: sin orden, imponer = subir especificidad.
3. **Tokens de componente solo cuando el componente tenga algo propio que imponer** (p. ej. `--financial-block-gap`), con defecto que apunta a un token semántico. Regla de corte: <30 componentes → no crear tokens de componente «por si acaso» (criterio de las guías de Figma/Rangle).
4. **Pruebas de contrato** (ya hay `themeStyles.test.ts`): prohibir en CSS de módulos colores literales y `@variant`; exigir que todo `var(--theme-*)` exista en `contract.css`. Esto da la «automaticidad rápida»: un módulo nuevo que use solo tokens nace con la identidad.
5. **D (esquema por componente en el tema)** se justifica solo si el usuario final debe editar reglas por componente desde `/themes`. Hoy el editor tiene conjunto cerrado global; adelantar D sería sobreingeniería. El camino hacia D queda abierto porque C ya deja una API de tokens por componente.

## 6. Decisiones que necesito de ti

- ¿El usuario final debe poder personalizar **por componente** (D), o basta que el *autor del componente* fije reglas propias (B+C)?
- ¿Los componentes del cuerpo (Markdown) y los del layout comparten los mismos tokens de componente o el layout conserva vocabulario aparte (`--theme-navigation-*`)?
- ¿Se retira el bloque de compatibilidad de `contract.css` en esta línea de trabajo?

## 7. Registro de estilos de módulos opcionales en `global.css` (tema aparte: no es de `theme`)

Es un problema de **gestión global de estilos**, no de theming. Se separa aquí porque la solución del §5 (capas, tokens de componente) no lo resuelve.

### 7.1 Situación actual

`src/shared/styles/global.css` importa a mano la hoja de cada módulo:

```css
@import "../../theme/browser/ui/styles/contract.css";
@import "../../financial-content/browser/ui/styles/financial-content.css";
@import "../../spreadsheets/browser/ui/styles/spreadsheets.css";
@import "../../rendering/browser/styles/component-blocks.css";
```

`Layout` y `LandingLayout` importan ese archivo; los componentes con `<style>` propio lo usan como `@reference` (Tailwind v4).

Problemas:

| Problema | Consecuencia |
|---|---|
| **Dependencia invertida**: `shared` (núcleo) importa módulos opcionales | Quitar o añadir un módulo exige editar un archivo ajeno a él; un módulo que se retira deja un `@import` roto |
| Registro manual y sin comprobación | Un módulo nuevo con CSS que olvida registrarse se ve sin estilos y nada avisa |
| Todo el CSS de todos los módulos viaja en todas las páginas | `financial-content.css` (50 usos de `--theme-*`) se descarga en páginas que no tienen bloques financieros |
| Sin orden de cascada declarado | El orden de los `@import` decide el ganador (ver §2.2) |
| Parte del contenido no es un componente Astro | Los bloques de Markdown los emite el renderizador como HTML; no hay componente desde el que importar su CSS |

Contexto verificado en la documentación: en Astro, un CSS importado en el frontmatter de un componente se empaqueta y se añade a la página automáticamente; Tailwind v4 detecta clases en los archivos del proyecto y `@source` registra rutas adicionales; los `<style>` de componentes se procesan de forma independiente, por eso necesitan `@reference`.

### 7.2 Alternativas

| # | Alternativa | Cómo funciona | Pros | Contras |
|---|---|---|---|---|
| G1 | **Statu quo + prueba** | Lista manual en `global.css`; una prueba falla si existe un `browser/**/styles/*.css` no importado | Cero cambios de arquitectura | Sigue la dependencia invertida |
| G2 | **Cada pieza importa su CSS** | El componente Astro hace `import "./x.css"` en su frontmatter | Idiomático en Astro; CSS solo en páginas que usan el componente; sin registro | No cubre los bloques de Markdown (no son componentes) |
| G3 | **Convención + `import.meta.glob`** | Cada módulo deja su hoja en una ruta convenida (p. ej. `src/<módulo>/browser/styles/module.css`) y un único archivo del núcleo la descubre con glob, igual que `loadLayoutPiece` ya hace con las piezas | El módulo se registra con solo existir; quitarlo quita su CSS; sin lista manual | Carga todo en todas las páginas; el orden hay que fijarlo con `@layer`; el glob de CSS en Astro debe probarse |
| G4 | **El registro declara sus estilos** | Cada bloque/pieza registrado declara `styles`; el renderizador o el layout los carga solo cuando la página usa ese bloque | Mejor rendimiento; el módulo es dueño de todo lo suyo, incluidos los bloques de Markdown | Es el más complejo: hay que conocer en render qué bloques aparecen y emitir las hojas |
| G5 | **Archivo generado** | Un script construye `modules.css` desde la lista de módulos compuestos en `Application` | Orden explícito y determinista | Paso de build extra; archivo generado que sincronizar |

### 7.3 Recomendación

> **Matizada por el §9.** Lo medido después (§9.3) muestra que G2 ordena la propiedad del CSS pero no reduce la carga, que G3 reproduce el problema de los globs y que el CSS que viaja con el bloque (`?inline`) sí es carga bajo demanda real.

**G2 donde haya componente + G3 para lo que no lo tenga**, con `@layer components` para el orden:

1. Los componentes Astro importan su propio CSS (G2); `global.css` deja de listarlos.
2. Lo que hoy solo vive en `global.css` por no tener componente (`financial-content`, `spreadsheets`, `component-blocks`) pasa a una ruta por convención y se descubre con glob (G3), igual que las piezas del layout.
3. `global.css` queda con lo verdaderamente global: Tailwind, `contract.css` y `base`/`prose`/`utilities`. La dependencia `shared → módulos` desaparece.
4. Una prueba comprueba la convención (toda hoja de módulo está en la ruta esperada y usa solo `--theme-*`).
5. G4 se deja para cuando el peso del CSS por página lo justifique; G3 no lo impide.

**Por verificar antes de implementar:** que el `import.meta.glob` de archivos CSS funciona en este proyecto Astro (en dev y en build), y que el orden de las capas se conserva entre las hojas importadas por glob y las de cada componente.

### 7.4 Decisión que necesito

- ¿Prefieres que todo el CSS de módulos viaje siempre (G3, simple) o que solo cargue donde se usa (G4, más trabajo)?

## 8. Apéndice: acoplamiento entre módulos y `theme`

Análisis hecho antes de aclarar que lo que se quería revisar era el §7. Se conserva porque sigue siendo válido, pero es secundario.

| # | Acoplamiento | Evidencia | Valoración |
|---|---|---|---|
| 1 | `layouts` ↔ `theme` (ciclo) | `Header` importa `ColorModeToggle` y `StateRestoreScripts` importa `ThemeNavigationController` desde `theme/browser`; `ThemesPage` importa `Layout` | El único serio |
| 2 | La resolución del tema ocurre en dos sitios | `DocumentPage`, `EditPage`, `NewPage` y `PreviewPage` llaman a `app.themeModule.resolveTheme`; luego `Layout` vuelve a pasar por `resolvePageTheme` | Duplicación; arrastra `application` a `documents` |
| 3 | `nanobooks` conoce la infraestructura de `theme` | `NanobookCard` y `NanobooksPage` importan `ThemeSummaryDto` desde `theme/browser/infrastructure/HttpThemeApi` | Pequeño |
| 4 | Contrato CSS `--theme-*` | 555 usos en 49 archivos | Deseado; falta lista oficial de tokens y un test que verifique que cada `var(--theme-*)` existe |

Propuesta: mover `ColorModeToggle` y `ThemeNavigationController` a `layouts`; que las páginas de `documents` pasen la referencia del tema a `Layout` en lugar de resolverlo; mover `ThemeSummaryDto` a `shared/theme`; añadir el test de contrato CSS. Antes del paso 2 hay que comprobar que esas páginas no usan el tema resuelto para nada más que reenviarlo.

## 9. Carga diferida de módulos y de su CSS: hallazgos medidos

Medido en este repositorio con Astro 7.1.6, Vite 8.2.1 y `@astrojs/node` (build de producción, leyendo el manifiesto de `dist/server/entry.mjs`). Todos los experimentos se revirtieron; lo que sigue es qué se midió, no qué quedó aplicado.

### 9.1 Lo aplicado hasta ahora

- Las hojas de `financial-content`, `spreadsheets` y `rendering` ya no las importa `global.css`: las importan sus componentes (commit `f6e16f5`, fusionado en `preview`). La vista previa, que inyecta HTML sin `RenderedDocument`, carga `component-blocks.css` con `ComponentBlockStyles.astro`. Un test impide que `global.css` vuelva a importar la hoja de un módulo.
- Sin commit: el glob de `loadLayoutPiece.ts` se estrechó a `{documents,navigation}`, con un test de las piezas registradas y un mensaje de error que dice dónde ampliarlo. **No escala** (mueve el registro manual de `global.css` a `layouts`), así que es un paso provisional.

### 9.2 Cómo decide Astro cada carga

| Qué | Cuándo se decide | Evidencia |
|---|---|---|
| CSS | Al construir, por ruta | `plugin-css.js` y `graph.js` recorren los importadores de cada hoja, **incluidos los `import()` dinámicos**, hasta una página o una frontera de propagación; `headElements()` escribe las `styles` de la ruta |
| Scripts de componente | Al renderizar | Desde Astro 5 no se hoistan: una instrucción `script` deduplica por página (`renderedScripts`) |
| Islas (`client:*`) | Al renderizar | El `<astro-island>` lleva su `component-url` |
| Código del servidor | Al llamar al `import()` | ESM normal; el chunk existe pero no se evalúa |

Un `import.meta.glob` normal es **diferido, no bajo demanda**: genera un `() => import(...)` por archivo, pero el build incluye todos los que encajan en el patrón, y con ellos su CSS.

### 9.3 Mediciones

Páginas (entradas de ruta del manifiesto) que reciben `financial-content.css`:

| Variante | Páginas |
|---|---|
| Glob de `layouts` y de `rendering` anchos (`/src/*/…`) | 10: `login`, `edit`, `new`, `preview`, vista de documento, `nanobooks`, `profile`, `themes`, `verify-email`, `/` |
| Solo el glob de `layouts` estrecho | 2: vista de documento y `/` |
| Solo el de `rendering` estrecho | 10 (basta un glob ancho para repartirlo) |
| Ambos estrechos | 0: la hoja ni se genera |
| Loaders con `import()` literal registrados desde `Application`, el componente importando su CSS | **31 entradas**, incluidos los endpoints (todas las rutas alcanzan `Application`) |
| CSS del bloque con `?inline` y un `<style>` emitido por el bloque | 0 rutas; la hoja (7,3 KB procesada) vive en un chunk del servidor |
| CSS del bloque con `?url` y un `<link>` | 0 rutas; archivo propio de 6,1 KB, cacheable |

Otros resultados:

- **JS de islas y scripts de componente:** no siguen el grafo de la ruta. Los JS de islas no aparecen en ninguna ruta del manifiesto y los scripts de componente van en un mapa global `script id → archivo`. El comportamiento fue idéntico con glob y con loaders explícitos.
- **`import(variable)` (por ejemplo `import(component)`) funciona en `astro dev` y falla en producción.** El build lo deja tal cual y Node lo ejecuta contra `/src/…astro`: `ERR_MODULE_NOT_FOUND`. Un `import()` con la ruta literal sí se empaqueta.
- **`?url` falla con hojas pequeñas:** con `inlineStylesheets: "auto"` (el valor por defecto) Astro elimina del build las hojas de menos de 4 KB, esperando inlinarlas. `spreadsheets.css` (1,8 KB) y `component-blocks.css` (0,5 KB) daban una URL a un archivo inexistente. Con `build.inlineStylesheets: "never"` se emiten.
- **Deduplicación:** un componente con 3 bloques emitió un solo `<style>`, antes del primer bloque; la petición siguiente volvió a emitirlo una vez. Clave: un `WeakMap` por `Astro.request`.
- **`?inline` y `?url` están procesados:** Tailwind v4 expande `@apply` en ambos si el CSS lleva `@reference "…/global.css"`. Con `?raw` queda sin procesar.
- **Tailwind en el marcado:** las utilidades usadas solo dentro de un bloque diferido (`decoration-wavy`) aparecen en el CSS global, porque Tailwind escanea todos los archivos. No son diferibles.
- **CSS Modules:** con `?inline` el CSS sale procesado con hashes que coinciden con el mapa de clases del import normal. Ese import normal, en cambio, lo ata a rutas.

### 9.4 Casos reales

| Caso | Problema | Resolución | Relación |
|---|---|---|---|
| [Astro #11404](https://github.com/withastro/astro/issues/11404) | CSS de componentes perezosos duplicado en la página | Un mantenedor: «problema de arquitectura»; «no hay forma de añadir CSS dinámicamente… por el streaming». Cerrado como not planned | Coincide con lo medido: es diseño, no bug |
| [Astro #8329](https://github.com/withastro/astro/issues/8329) | «Unable to preload CSS» con `import.meta.glob` tras construir | Corregido (PR #8351); rodeo `inlineStylesheets: "never"` | Glob y CSS ya tuvieron fricción |
| [Astro #18767](https://github.com/withastro/astro/issues/18767) | Desde 7.4.10, un componente cargado con `import()` perdía su CSS | Corregido en 2026-12 | El reparto de CSS cambia entre versiones menores |
| [Remix `links`](https://remix.run/docs/en/v1/guides/styling) | — | Cada ruta declara sus hojas; se añaden y quitan con la ruta | Patrón de declaración explícita por quien renderiza |
| Storyblok + Astro | Mapa nombre → componente, autodescubierto | — | Es el patrón actual; no encontré caso que trate el CSS por bloque |

La guía de estilos de Astro documenta `?raw` y `?url` en componentes como rodeo para sacar el CSS del flujo normal (leída solo parcialmente).

### 9.5 Por qué el registro lleva la ruta como texto

El comentario de `d02a939` (2026-11-10) lo explica: `component` es un texto «para que el Worker cargue el registro sin cargar componentes». El Worker de la vista previa registra las mismas definiciones y no puede empaquetar un `.astro`. El glob existe para pasar de ese texto a un módulo, porque un `import(variable)` no se empaqueta.

### 9.6 Contrato propuesto: tres canales

| Canal | Contenido | Lo conoce | ¿Worker? |
|---|---|---|---|
| Definición (`shared`) | `name` y esquema `props` | `rendering`, Worker, agentes | Sí |
| Vista (servidor) | `load: () => import("…astro")` con ruta literal | El módulo dueño y `rendering` | No |
| Estilos | CSS que viaja con el componente | El componente | No |

1. **Bloques.** `ComponentBlockDefinition` pierde `component`. Cada módulo de servidor aporta un `blockViews.ts` y lo registra al componerse. `DocumentPieceResolver` recibe `blocks` y `views` y devuelve `{ kind: "island", name, props, load }`; `BlockHost` hace `(await load()).default`. Desaparecen `blockComponents.ts` y su glob. `renderingModule.assertComplete()` comprueba al arrancar que cada bloque tiene vista y cada vista un bloque.
2. **Piezas de layout.** `LayoutPieceDefinition` gana `load` y pierde `component`. Se borra `loadLayoutPiece.ts`.
3. **Estilos.** Un `ModuleStyle.astro` en `shared/styles` emite un `<style>` una vez por petición con el CSS importado con `?inline`. Regla: un bloque no trae `<style>` de Astro ni `import "x.css"` normal, porque con loaders registrados desde `Application` su CSS volvería al grafo y se repartiría a todas las rutas. Un test lo comprueba leyendo los `import()` de los `blockViews.ts`.
4. **`global.css`** conserva Tailwind, el contrato del tema y los fundamentos compartidos.

Orden: (1) `ModuleStyle` y su test; (2) las hojas de los tres módulos pasan a `ModuleStyle`; (3) contrato de vistas y los cuatro proveedores (`financial-content`, `spreadsheets`, `navigation`, la demo de `application`); (4) piezas de layout con `load`; (5) tests, READMEs y medición final.

### 9.7 No verificado y decisiones

- No probé `ModuleStyle` con `ClientRouter` ni con `astro dev`, y no renderizé una página real: los resultados salen del build y del manifiesto, y de la Container API.
- En Vitest el `?inline` devuelve el CSS vacío (Vitest no procesa CSS no modular); la hoja real solo se verifica en el build.
- Los `<style>` de Astro de las piezas de layout (`TocNav`, `SidebarNav`, `Breadcrumb`) seguirán en el grafo y llegarán a las páginas con `Layout`.
- Quitar `component` de la definición compartida toca los tests de `rendering/shared`, `blocks.test.ts` y los de los agentes.
- Cada documento con bloques llevaría su hoja en el HTML (unos 6 KB sin comprimir en `financial-content`); `?url` la haría cacheable, pero exige decidir `inlineStylesheets`.
- **Decisiones:** `?inline` o `?url` para las hojas de módulo (recomiendo `?inline`), y si el contrato se implementa por fases (1 y 2 primero) o de una vez.

## 10. Frontera entre tokens del núcleo y tokens de módulo

Medido sobre `src` (uso de `var(--theme-*)` fuera de `contract.css`, sin tests). Estado: propuesta con dos decisiones ya tomadas (§10.5).

### 10.1 Regla de corte

Un token es **núcleo** si lo consumen dos o más módulos distintos, o si es un valor de identidad que controla el editor de `/themes`. Es **de módulo** si lo consume un solo módulo y es un rol derivado, no una decisión de identidad. El dueño de un token de módulo es el módulo que lo consume: lo declara en su hoja con un valor por defecto expresado en tokens del núcleo, nunca un literal.

### 10.2 Núcleo (dueño `theme`, contrato público y congelado)

| Grupo | Tokens | Evidencia |
|---|---|---|
| Color | `page-bg`, `surface-bg`, `surface-raised`, `text`, `text-muted`, `accent`, `accent-text`, `border`, `border-subtle`, `link`, `focus-ring`, `selection-*` | 9–14 módulos |
| Estado | `status-error/warning/success/info` | 5 módulos |
| Tipografía | `font-body/heading/code`, `font-scale`, `body-line-height`, `heading-scale`, `paragraph-gap`, `reading-measure` | los controla el editor |
| Forma y densidad | `control-radius`, `panel-radius`, `cover-radius`, `cover-spine-width`, `content-gap`, `space-inline/block/section` | 5–10 módulos |
| Decoración | `decoration-pattern-*`, `decoration-corner-image`, `decoration-shadow` | 10 módulos |
| Escalas derivadas | `border-soft/medium/strong`, `action-primary/hover/active`, `control-disabled` | hoy solo `shared`, pero son escalas de tokens base |

### 10.3 De módulo (salen de `contract.css`)

| Token actual | Dueño | Motivo |
|---|---|---|
| `navigation-sidebar-*`, `navigation-breadcrumb-*`, `navigation-selected-*` | `navigation` | solo lo usa `navigation` |
| `drawer-backdrop` | `layouts` | solo `layouts`; un test lo fija a propósito |
| `content-inline-code-*`, `content-block-code-*`, `content-quote-bg` | `rendering` (decidido: `prose.css` pasa a `rendering`) | solo lo usa `prose.css` |

### 10.4 Casos que no encajan

- `--theme-navigation-index-card-hover` lo usan `documents` (3), `layouts` (2), `navigation` (2), `nanobooks` (1) y `shared` (1): es una superficie con hover genérica y pasa al núcleo con otro nombre (p. ej. `--theme-surface-hover`). `--theme-navigation-index-card-bg`, que solo usa `shared/components/index-card.css`, se resuelve con esa hoja.
- `--theme-error` no existe: `DocumentUnlockForm.astro:33` usa `var(--theme-error, #b3261e)`, el token nunca se define y siempre cae al literal. Debe ser `--theme-status-error`. Es un fallo, no una decisión de diseño.
- Quedan en `shared` `utilities.css`, `hatch.css` e `index-card.css`; su dueño real está por decidir (tras mover `prose.css` a `rendering`).

### 10.5 Decisiones tomadas

1. **`prose.css` va en `rendering`.** Los tokens de código y cita son de `rendering`.
3. **El id del módulo es un campo explícito del registro**, no se deriva del nombre del paquete.
2. **Los tokens de módulo llevan una identidad única, no un prefijo genérico.** Motivo: habrá un número indeterminado de módulos, y varios podrán compartir una responsabilidad resolviéndola distinto (dos navegaciones, dos renderizadores). El nombre debe identificar a la **implementación**, no a la responsabilidad.

### 10.6 Propuesta de nombres (a validar)

```
--theme-<rol>                       núcleo (dueño theme)
--nb-<idModulo>-<rol>               token de un módulo
```

- `idModulo` es la identidad única del módulo y **un campo explícito de su registro** (decidido), no se deriva del nombre del paquete: así renombrar o mover un paquete no cambia sus tokens. Forma sugerida: minúsculas, dígitos y guiones, con el espacio del autor para terceros (`navigation`, `rendering`, `acme-nav-tree`). Dos implementaciones de la misma responsabilidad tienen ids distintos y por tanto tokens distintos (`--nb-navigation-sidebar-bg` y `--nb-acme-nav-tree-sidebar-bg`) y no pueden pisarse.
- `nb-` es fijo y evita choques con las variables de Tailwind v4 (`--color-*`, `--spacing`, `--font-*`, `--breakpoint-*`…), y con cualquier hoja de terceros.
- El registro de módulos rechaza en el build un `idModulo` duplicado, y un test comprueba que cada `--nb-<id>-*` se declara y usa solo bajo el módulo `<id>`.
- Un módulo declara el valor por defecto en su hoja: `:root { --nb-navigation-sidebar-bg: var(--theme-page-bg); }`. Un tema o nanobook puede redefinirlo; `theme` no lo conoce ni lo valida.
- Si dos implementaciones deben ser intercambiables (misma responsabilidad), el contrato común se define aparte como una lista de **roles** con nombre (p. ej. `sidebar-bg`) que cada una implementa bajo su propio id; no se comparte el nombre del token.

**No verificado:** el esquema de ids está pensado para módulos resueltos en build (paquetes de workspace con imports literales); no cubre carga en ejecución. Queda por definir el formato exacto del campo (patrón admitido, longitud) y dónde se valida su unicidad.

## Fuentes

- [Astro: Styles and CSS](https://docs.astro.build/en/guides/styling/)
- [Astro: Scripts y eventos](https://docs.astro.build/en/guides/client-side-scripts/)
- [Astro issue #11404](https://github.com/withastro/astro/issues/11404)
- [Astro issue #8329](https://github.com/withastro/astro/issues/8329)
- [Astro issue #18767](https://github.com/withastro/astro/issues/18767)
- [Vite: funciones (`?inline`)](https://vite.dev/guide/features)
- [Vite: assets estáticos (`?url`)](https://vite.dev/guide/assets)
- [Remix: estilos y `links`](https://remix.run/docs/en/v1/guides/styling)
- [Astro: Imports (CSS)](https://docs.astro.build/en/guides/imports/)
- [Tailwind CSS: detecting classes in source files (`@source`)](https://tailwindcss.com/docs/detecting-classes-in-source-files)
- [Tailwind CSS: compatibility (`@reference`)](https://tailwindcss.com/docs/compatibility)
- [Design token architecture — Figma](https://www.figma.com/resource-library/design-token-architecture/)
- [The Many Faces of Themeable Design Systems — Brad Frost](https://bradfrost.com/blog/post/the-many-faces-of-themeable-design-systems/)
- [Developing your token structure — Rangle](https://rangle.io/blog/developing-your-token-structure)
- [Material Web theming](https://material-web.dev/theming/material-theming)
- [CSS Shadow Parts](https://drafts.csswg.org/css-shadow-parts)
- [Styling Web Components — Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/html/styling-web-components)
- [Obsidian: About styling](https://docs.obsidian.md/Reference/CSS+variables/About+styling)
- [Obsidian: Build a theme](https://docs.obsidian.md/Themes/App+themes/Build+a+theme)
- [Docusaurus: Styling and layout](https://docusaurus.io/docs/styling-layout)
- [Starlight: CSS & Styling](https://starlight.astro.build/guides/css-and-tailwind)
- [Starlight April update (layers)](https://astro.build/blog/starlight-034/)
- [WordPress theme.json](https://developer.wordpress.org/block-editor/developers/themes/theme-json/)
- [WordPress: per-block CSS (6.2)](https://developer.wordpress.org/news/2023/04/per-block-css-with-theme-json/)
- [WordPress: block style variations (6.6)](https://developer.wordpress.org/news/2024/06/styling-sections-nested-elements-and-more-with-block-style-variations-in-wordpress-6-6/)
- [CSS @scope — MDN](https://developer.mozilla.org/docs/Web/CSS/@scope)
- [Modern CSS theming — Una Kravets](https://una.im/modern-css-theming)

Limitaciones: la búsqueda no cubrió compatibilidad actual de `@scope`/style queries ni el detalle de `::part` en Polaris; verificar en MDN/caniuse antes de adoptar. No audité cada CSS de módulos en busca de literales (solo conteo en `spreadsheets.css`).
