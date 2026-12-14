# Layout: región `overlay` y ajuste opcional a la región

**Fecha:** 2026-12-14 · **Estado:** borrador, por evaluar · **Módulos:** `layouts` (y el estilo que toque de `theme`)

Base del análisis: rama `preview` (0ee1a50). Este documento recoge la idea; no hay código cambiado.

## Punto de partida

`layouts` ya tiene regiones con nombre (`pieces/regions.ts`): `header-bottom`, `left-side`, `right-side`, `footer` (varias o una pieza, según `LAYOUT_REGION_CARDINALITY`) y `background`. Cada módulo registra piezas `{ name, component, regions, props, label? }`, el documento declara cuál ocupa cada región y `LayoutRegion` las dibuja con sus props y el `context` de la página. Las piezas siguen siendo módulos opcionales compuestos en `Application`: ninguna página las nombra.

Hoy el layout da una caja y **la pieza decide su tamaño** (en `header-bottom` se espera `min-w-0`; en los laterales la pieza fija su ancho y su `sticky`).

## Cambio 1: región `overlay`

Una capa que cubre toda la página, por encima del contenido. Es el espejo de `background`, que es una capa fija detrás de todo, `aria-hidden` y con `pointer-events: none` forzado sobre todos sus hijos.

### Contrato propuesto

| Aspecto | Propuesta | Por qué |
|---|---|---|
| Cardinalidad | `many` | Es la región donde conviven cosas independientes (banner, asistente flotante, un diálogo). Una sola pieza obligaría a un componente contenedor. |
| Caja del layout | `position: fixed; inset: 0` con `pointer-events: none` en el contenedor | La capa no debe bloquear el contenido. |
| Interacción | La pieza activa `pointer-events: auto` solo en lo que sea interactivo | Inverso a `background`, que fuerza `none` a todo. No se debe copiar su `!important`. |
| Accesibilidad | Sin `aria-hidden`; la pieza declara su `role` (`dialog`, `status`, etc.) y gestiona foco | A diferencia de `background`, el overlay tiene significado. |
| Orden de apilado | Debajo de `ToastHost` (100) y, por decidir, por encima o por debajo del header (50), los paneles laterales (50-61) y los menús (70) | Hoy no hay una escala de z-index documentada; hay que fijarla antes de añadir otra capa. |
| Región vacía | No dibuja nada; el contenedor se oculta con el mismo `:has(> :not(script, style))` | Igual que las demás regiones. |
| Navegación | Se redibuja con `ClientRouter`; si una pieza debe sobrevivir al cambio de página, necesitará `transition:persist` | Decidir si es contrato del layout o de la pieza. |

### Decisiones abiertas
1. **Escala de apilado.** ¿El overlay cubre el header sticky? Un modal sí debería; un asistente flotante no. Opción: el layout expone dos niveles (`overlay` bajo el header y menús, modal por encima) o una sola capa y el modal lo resuelve la pieza. Mi inclinación: una sola región y una escala nombrada de z-index como tokens del layout, sin dos regiones.
2. **Foco y Escape.** Si el overlay admite diálogos, ¿quién atrapa el foco, el layout o la pieza? En los laterales el layout hace Escape/cierre; aquí conviene dejarlo en la pieza (el layout no sabe qué es modal).
3. **Qué pasa con `overflow-x-hidden` del `body`.** Un `fixed` no se recorta, pero hay que comprobarlo en móvil con los paneles laterales abiertos.
4. **Piezas de ejemplo.** Para validar el contrato hace falta al menos una pieza real; sin consumidor no se añade la región (criterio ya acordado para primitivos en `theme`).

## Cambio 2: ajuste automático a las dimensiones de la región (opcional)

Que una pieza pueda **adaptarse al espacio que le da su región** sin fijar tamaños propios, y que sea opt-in para no cambiar las piezas existentes.

### Opciones

- **A. Contenedor de región (recomendada).** `LayoutRegion` (o un envoltorio por región) declara `container-type: inline-size` y `container-name: region-<nombre>`. Las piezas usan `cqw`/`@container` en sus estilos. El layout no mide nada ni usa JS. Para `fit: "fill"` el contenedor además se estira (`width/height: 100%`).
- **B. Propiedad en la definición de pieza.** `LayoutPieceDefinition` gana `fit?: "content" | "fill"` (por defecto `"content"`, el comportamiento actual). Con `fill`, el layout envuelve la pieza en una caja que ocupa la región.
- **C. Variables CSS** (`--region-width`, `--region-height`) fijadas por JS con `ResizeObserver`. Más flexible, pero añade JS y parpadeo con SSR; no recomendada.

Recomiendo **A + B**: A da la capacidad (CSS puro) y B el interruptor por pieza.

### Riesgos concretos
- **El envoltorio rompe lo que hoy depende de "hijo directo"**: los laterales requieren que la pieza sea hijo directo de la fila, y la detección de región vacía usa `:has(> :not(script, style))`. Por eso el envoltorio solo debe existir con `fit: "fill"` o usar `display: contents`.
- **`container-type: size` exige tamaño explícito**: en `header-bottom` el alto lo dicta el contenido, así que ahí solo es viable `inline-size`. El `fit` por eje depende de la región; la validación del registro debe rechazar combinaciones que no apliquen.
- **Estilos de `theme`**: las reglas de componentes viven en `@layer nb-components` y `themeStyles.test.ts` prohíbe `@variant` en componentes. Los `@container` se escriben igual que los `@media`; hay que comprobar que Astro no descarte las reglas por ámbito.
- **Por región**: `overlay` y `background` son de tamaño de ventana, `footer` es de ancho `max-w-4xl`, los laterales fijan su ancho; el contrato del ajuste debe decir qué dimensión es "la región" en cada una (se añade a «Contrato de las regiones» del README).

## Orden sugerido
1. Documentar la escala de apilado actual (header 50, laterales 50-61, menús 70, toasts 100) y decidir dónde cae el overlay.
2. Añadir la región con una pieza real mínima y su prueba en `pieces/*.test.ts` (cardinalidad, validación y guía `layout` para agentes, que se genera desde el registro).
3. Contenedor de región (opción A) y `fit` (opción B) en una segunda entrega, con un consumidor real.
4. Actualizar `src/layouts/README.md` (tabla «Contrato de las regiones») en el mismo commit.
