# Documents: plantilla con marcas y datos dinámicos aparte

**Fecha:** 2026-12-14 · **Estado:** borrador, por evaluar (no hay decisión de migrar) · **Módulos:** `documents`, `rendering` (bloques), `spreadsheets` (primer caso), `agents`

Base del análisis: rama `preview` (0ee1a50). Este documento recoge la idea y mi lectura; no hay código cambiado.

## La idea

Guardar el Markdown como **plantilla** con marcas y los datos dinámicos en un atributo aparte. Hoy un bloque se guarda completo:

````markdown
```spreadsheet
title: Presupuesto editable
columns: [Concepto, Mensual, Anual]
rows:
  - [Arriendo, 1800000, 21600000]
```
````

Con el contrato nuevo, el cuerpo llevaría marcas (`{title}`, `{data_a1}`…) y los valores vivirían en otro lugar, que se une al recuperar el documento.

Dos objetivos:
1. **Recuperación atómica y precisa** de los datos, útil con cargas grandes.
2. **Proteger datos sensibles**: guardarlos cifrados y descifrarlos solo en ejecución, al recuperarlos.

## Cómo está hoy (relevante)

- `document` guarda `body` (Markdown completo), `metadataJson`, `rawFrontmatter`, `contentHash` y `revision` en una sola fila; la concurrencia es optimista por documento.
- `ReadDocument` es el único punto que aplica la protección por contraseña (`secured`). Un documento sin acceso sale **redactado** (`Document.redacted()`: sin cuerpo ni descripción).
- Hay una caché de fuente por nanobook (en memoria o Runtime Cache de Vercel) con el documento ya leído.
- El editor, el Worker de vista previa y los agentes (MCP) trabajan con el Markdown completo; existe un test de paridad entre el render del servidor y el del Worker.
- Ya hay edición **atómica de celdas**: `spreadsheets/server/domain/replaceSheetCells.ts` localiza el fence `spreadsheet` en el Markdown y reemplaza solo sus filas (con `SaveSpreadsheet`).
- El README de documents ya prevé «secciones de frontmatter registrables» cuando un segundo módulo necesite guardar su propia sección. Esta idea es de la misma familia (datos que un módulo posee y documents solo transporta).

## Mi lectura

Las dos metas son válidas, pero **no necesitan el mismo mecanismo** y conviene separarlas.

### 1. Recuperación atómica
- Una plantilla con marcas, por sí sola, **no da lectura parcial**: para dibujar el bloque hacen falta todos sus valores. El beneficio aparece solo si los datos se guardan **direccionables** (por clave o por fila) y la lectura puede pedir un subconjunto (paginación, rango visible, una hoja de varias).
- Para eso conviene que la unidad de almacenamiento sea el **bloque** (o la fila), no la celda: una fila por celda multiplica filas y consultas para un beneficio mínimo.
- Es una ganancia para bloques de datos grandes, no para documentos en general. Un documento de prosa no tiene datos que separar. Recomiendo **opt-in por tipo de bloque**, no migrar todo el cuerpo.
- Costo a pagar: se pierde que el Markdown sea la única fuente de verdad (editor, vista previa, agentes, copia, búsqueda de texto, diferencias entre revisiones).

### 2. Cifrado
- Es la meta con más sentido, pero depende de una decisión previa: **¿contra qué amenaza?**
  - *Filtración de la base de datos*: basta una clave de servidor (p. ej. derivada con HKDF, como ya se hace para los grants de `DocumentPasswordPolicy`). Es viable y barato. El servidor ve el texto plano al recuperar.
  - *Operador / servidor comprometido*: exige claves por usuario o derivadas de la contraseña del documento. Choca con agentes, caché, vista previa en Worker y recuperación de contraseña. Es otro proyecto.
- Cifrar **no es control de acceso**. `secured` (contraseña) decide quién lee; el cifrado protege el dato en reposo. Deben seguir separados, y el descifrado debe ocurrir **después** de autorizar, dentro de `ReadDocument`. Encaja bien con la redacción actual: un documento redactado no descifra nada.
- Zonas que se quedarían con texto plano y hay que cerrar: la **caché de fuente** (guarda el documento leído; para documentos con datos cifrados debe guardar la plantilla sin datos o saltarse la caché), `contentHash`, `rawFrontmatter`, el grafo de `navigation` y los **headings** (se extraen del cuerpo), y los **eventos** `document.*`.
- Rotación de claves: guardar la versión de clave junto al dato desde el inicio.

### 3. Problemas técnicos de la sintaxis propuesta
- **`{x}` es un mapa en YAML.** `columns: [{col1}, {col2}]` se parsea como una lista de mapas con valor nulo, no como marcas. Las marcas deben ser texto reconocible (p. ej. `"{{col1}}"`) o usar una etiqueta YAML.
- **Sustituir texto antes de parsear permite inyección.** Un valor como `x], [y` alteraría la estructura del bloque. La sustitución debe hacerse **sobre el valor ya parseado** (el árbol), no sobre el texto, y se serializa después.
- **Los tipos se pierden.** Hoy `350000.5` es un número; una marca que se sustituye devuelve texto. Hay que guardar el tipo con el dato y respetarlo al unir (el esquema zod del bloque ya lo exige).
- **El inverso es el problema difícil.** Al guardar desde el editor llega Markdown completo: ¿qué parte es plantilla y cuál es dato? No se puede inferir de forma genérica. La respuesta natural es que **cada bloque declare sus rutas de datos** (`title`, `columns[*]`, `rows[*][*]`) junto a su esquema en el registro de `rendering`, y que una separación (plantilla + datos) y su inversa (expandir) se generen a partir de ellas. Los nombres de las marcas (`data_a1`) deberían **generarse** a partir de la ruta, no escribirlos a mano.
- **Concurrencia.** Con datos aparte, `expectedRevision` debe cubrir plantilla y datos en la misma transacción, o los datos necesitan su propia revisión.

### 4. Quién es dueño
`rendering` no conoce a otros módulos de negocio y recibe documentos por forma estructural. La unión plantilla+datos es un paso de `documents` (al leer y al escribir), apoyado en las rutas de datos que cada bloque declara; el cifrado va tras un puerto (p. ej. `DataCipher`) con un adaptador de clave de servidor, para poder cambiar de estrategia sin tocar el dominio.

## Recomendación

No migrar el contrato general. Hacer primero una **prueba acotada con `spreadsheet`** (ya tiene edición atómica de filas y un esquema claro):

1. Los bloques declaran sus rutas de datos (registro de `rendering`).
2. `documents` guarda plantilla + datos (una fila de datos por bloque, con tipo y versión de clave) y expande al leer, después de autorizar.
3. El expandido es lo que ven editor, vista previa y agentes (nadie trabaja con la plantilla cruda).
4. Cifrado con clave de servidor tras un puerto; caché y headings resueltos para esos documentos.
5. Medir con una hoja grande si la lectura parcial aporta algo real antes de generalizar.

## Preguntas abiertas para decidir
- ¿Cuál es la amenaza a cubrir con el cifrado (base de datos filtrada u operador)?
- ¿Qué tamaños de dato motivan la recuperación atómica? Con hojas de unos cientos de filas, el cuerpo entero probablemente no es el cuello de botella.
- ¿Los agentes deben ver el valor descifrado? (hoy un documento protegido sale redactado para ellos.)
- ¿Los datos se versionan con el documento (revisiones) o tienen vida propia?
- ¿Se permite Markdown con marcas escrito a mano por el autor, o solo el que genera el sistema?
