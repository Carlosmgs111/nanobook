# Migración de `preview` a `main`

Lo que hay que hacer en la base de datos de `main` al desplegar los cambios de `preview` (rango `01c65b0..preview`).

## Esquema: nada que migrar

- `drizzle/` es idéntico en ambas ramas (`0000_initial.sql`); `drizzle-kit generate` responde «No schema changes».
- El único cambio de esquema es que `theme.base_theme_id` dejó de ser un enum de TypeScript. En SQLite no genera SQL: la columna ya era `text NOT NULL`.
- Los temas guardados con ids retirados (`classic`, `nanobook`, `herbario`, `plano`, `monocromo`, `companio`) se leen como `default`; no hay que tocar filas.
- `pnpm database:migrate` contra `main` queda como no-op. Se puede correr por costumbre.

## Datos: tres migraciones

Ambas **simulan por defecto**; solo escriben con `--apply`. Se corren contra la base de `main` con `--database-url` (y `DATABASE_AUTH_TOKEN` en el entorno si es Turso). Cada una imprime la base de destino antes de actuar: léela.

### 1. Layout de los documentos (obligatoria)

Escribe en los documentos sin `layout` el que se ve hoy (migas, navegación y TOC). Desde estos cambios, una región que el documento no declara queda vacía.

```powershell
pnpm documents:migrate-layout --database-url <url-de-main>           # simulación
pnpm documents:migrate-layout --database-url <url-de-main> --apply   # escribe
```

- `already`: ya declara `layout`; no se toca.
- `missing`: recibe el layout por defecto.
- No emite eventos. Las cachés las renueva el despliegue (memoria) y el namespace `document:v3` (Vercel).

### 2. Índices con el bloque `index-list`

Lleva los documentos índice al bloque `index-list`, para que la página de un índice muestre su lista.

```powershell
pnpm documents:migrate-index-list --database-url <url-de-main>           # simulación
pnpm documents:migrate-index-list --database-url <url-de-main> --apply   # escribe
```

- `already`: ya tiene el bloque; no se toca.
- `placeholder`: cuerpo vacío o solo un título; se reemplaza por el bloque.
- `hidden`: trae contenido que nunca se mostró. Por defecto no se toca y se informa. Con `--include-hidden` se le añade el bloque al final y ese contenido pasa a verse. Revisa la lista antes de usarlo.

### 3. Atributo `position` (limpieza, no bloquea el despliegue)

El atributo `position` se eliminó: los hermanos se ordenan por título. El código nuevo ignora el campo si sigue guardado, así que esta migración solo limpia los datos.

```powershell
pnpm documents:migrate-remove-position --database-url <url-de-main>           # simulación
pnpm documents:migrate-remove-position --database-url <url-de-main> --apply   # escribe
```

- `clean`: no declara `position` ni en los metadatos ni en el frontmatter; no se toca.
- `pending`: lo declara en alguno de los dos; se quita de ambos.
- Sube la revisión de cada documento que cambia: un editor abierto sobre uno de ellos dará conflicto en su siguiente guardado. Conviene correrla sin sesiones de edición activas.
- Un cliente de la API o un agente que aún envíe `position` no falla: el valor se descarta.

## Orden

1. Simular las tres y revisar los informes.
2. Aplicar `documents:migrate-layout`.
3. Aplicar `documents:migrate-index-list` (con `--include-hidden` solo si se revisó).
4. Desplegar `main`.
5. Aplicar `documents:migrate-remove-position` cuando no haya ediciones en curso (puede ir antes o después del despliegue).

Las migraciones de datos son idempotentes (`already` no se reescribe), así que repetirlas es seguro.
