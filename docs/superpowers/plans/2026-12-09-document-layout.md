# Layout declarado por el documento — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada documento declare en su frontmatter (`layout`) qué pieza ocupa cada región del layout, y que esa declaración se valide al escribir y se interprete al leer para cargar las piezas bajo demanda.

**Architecture:** `documents` parsea la declaración a un objeto de valor (`DocumentLayout`), la guarda como dato plano en `DocumentMetadata.layout`, la valida al escribir con un puerto (`LayoutValidator`) y la copia al crear. `layouts` reemplaza el registro por región por un registro de piezas con nombre (`createLayoutPieceRegistry`), valida las colocaciones (`validateLayout`) y dibuja las regiones a partir de la lista que le pasa cada página. `Application` arma el registro, el validador y el layout por defecto.

**Tech Stack:** Astro 6 (SSR), TypeScript, zod 4, yaml 2, Drizzle + libSQL, vitest 4.

**Especificación:** [docs/superpowers/specs/2026-12-09-document-layout-design.md](../specs/2026-12-09-document-layout-design.md)

**Ajuste respecto de la especificación:** `LayoutDeclaration` se guarda en la forma que escribe el autor (región → lista de `nombre` o `{ nombre: props }`), no como `{ name, props }[]`. Así el mismo dato viaja sin traducción entre el YAML del editor, la API y `metadataJson`; la forma normalizada solo existe dentro de `DocumentLayout`.

**Convenciones del repositorio:** mensajes de commit en español con Conventional Commits (`feat(documents): …`) y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; comentarios y textos de usuario en español; nombres de pruebas en inglés. Pruebas: `npx vitest run <ruta>`; todo: `npm test`.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/documents/server/domain/layout/DocumentLayout.ts` (nuevo) | Objeto de valor: `parse`, `toDeclaration`, `placements`, `toFrontmatterYaml`. Tipos `LayoutDeclaration`, `LayoutPlacement`. |
| `src/documents/server/domain/errors.ts` | `DocumentLayoutIssue`, `InvalidDocumentLayoutError`; entra en `DocumentServiceError`. |
| `src/documents/server/domain/ports/LayoutValidator.ts` (nuevo) | Puerto de validación contra el registro de piezas. |
| `src/documents/server/domain/types.ts` | `DocumentMetadata.layout?: LayoutDeclaration`. |
| `src/documents/server/domain/Document.ts` | Guarda, conserva (`redacted`) y escribe en el frontmatter la declaración; `getLayout()`. |
| `src/documents/server/domain/hash.ts` | `serializeMetadata` incluye `layout`. |
| `src/documents/server/infraestructure/repository/DrizzleContentRepository.ts` | `mapRow` lee `layout` de forma tolerante. |
| `src/documents/server/infraestructure/cache/VercelDocumentSourceCache.ts` | Namespace `document:v3`. |
| `src/documents/server/application/layout/checkLayout.ts` (nuevo) | Parseo estricto + validación, compartido por crear y actualizar. |
| `src/documents/server/application/{CreateDocument,UpdateDocument}.ts` | Precedencia al crear; conservar al omitir al actualizar. |
| `src/documents/server/application/dto/*`, `infraestructure/rest/mappers/toDocumentInput.ts`, `infraestructure/rest/utils.ts`, `infraestructure/agents/{registerDocumentAgentTools,documentToolErrors,registerDocumentAgentGuides}.ts` | Camino de escritura y errores. |
| `src/documents/browser/infraestructure/documentWriter/HttpDocumentWriter.ts` | El editor envía `layout`. |
| `src/documents/server/layoutPieces.ts` (nuevo) | Definición de la pieza `toc`. |
| `src/navigation/server/layoutPieces.ts` (nuevo) | Definiciones de `breadcrumb` y `navigation`. |
| `src/layouts/pieces/` (nuevo: `regions.ts`, `LayoutPieceRegistry.ts`, `validateLayout.ts`, `PageRegions.ts`, `layoutPiecesGuide.ts`, `loadLayoutPiece.ts`, `index.ts`) | Regiones, registro, validación, regiones de una página, guía de agente y carga diferida. |
| `src/layouts/Layout.astro`, `components/{LayoutShell,Header,Footer,Background,SidePanel,SidePanelToggle,LayoutRegion}.astro` | Dibujan desde `PageRegions`. |
| `src/documents/browser/ui/pages/{DocumentPage,EditPage,NewPage,PreviewPage}.astro` | Pasan `layout={document.getLayout().placements()}`. |
| `src/application/server/defaultDocumentLayout.ts` (nuevo) | Layout por defecto (migas, navegación, TOC). |
| `src/application/server/Application.ts`, `src/nanobooks/server/index.ts`, `src/documents/server/index.ts` | Composición. |
| `scripts/migrate-document-layout.ts` (nuevo) | Migración única. |
| A retirar: `src/layouts/regions/`, `src/navigation/browser/layoutPieces.ts(+test)`, `src/documents/browser/layoutPieces.ts(+test)`, `NavigationLayoutModule` | Registro por región anterior. |

---

### Task 1: Objeto de valor `DocumentLayout` y su error

**Files:**
- Create: `src/documents/server/domain/layout/DocumentLayout.ts`
- Create: `src/documents/server/domain/layout/DocumentLayout.test.ts`
- Modify: `src/documents/server/domain/errors.ts` (al final)

- [ ] **Step 1: Agregar el error al dominio**

Al final de `src/documents/server/domain/errors.ts`, antes de `export type DocumentServiceError`:

```ts
/** Un problema de la declaración `layout` de un documento: dónde y por qué. */
export interface DocumentLayoutIssue {
  /** Región tal como la escribió el autor; vacía si el problema es de toda la declaración. */
  region: string;
  /** Pieza tal como la escribió el autor; vacía si el problema no es de una pieza. */
  name: string;
  message: string;
}

export class InvalidDocumentLayoutError extends Error {
  constructor(public readonly issues: readonly DocumentLayoutIssue[]) {
    super(
      `Layout inválido: ${issues
        .map(({ region, name, message }) => `${[region, name].filter(Boolean).join(" · ") || "layout"}: ${message}`)
        .join("; ")}`,
    );
    this.name = "InvalidDocumentLayoutError";
  }
}
```

Y en la unión:

```ts
export type DocumentServiceError =
  | DocumentAlreadyExistsError
  | DocumentNotFoundError
  | DocumentRevisionConflictError
  | InvalidDocumentIdError
  | ParentNotFoundError
  | InvalidDocumentError
  | InvalidDocumentLayoutError;
```

- [ ] **Step 2: Escribir las pruebas que fallan**

`src/documents/server/domain/layout/DocumentLayout.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { InvalidDocumentLayoutError } from "../errors";
import { DocumentLayout } from "./DocumentLayout";

describe("DocumentLayout", () => {
  it("accepts a bare name, a single-entry map with props and lists mixing both", () => {
    const layout = DocumentLayout.parse({
      "header-bottom": ["breadcrumb"],
      "left-side": "navigation",
      "right-side": { toc: { depth: 3 } },
      footer: ["credits", { links: { columns: 2 } }],
    }).getValue();

    expect(layout.placements()).toEqual([
      { region: "header-bottom", name: "breadcrumb", props: {} },
      { region: "left-side", name: "navigation", props: {} },
      { region: "right-side", name: "toc", props: { depth: 3 } },
      { region: "footer", name: "credits", props: {} },
      { region: "footer", name: "links", props: { columns: 2 } },
    ]);
  });

  it("writes back the author's form, always as lists", () => {
    const layout = DocumentLayout.parse({ "left-side": "navigation", "right-side": { toc: { depth: 3 } } }).getValue();

    expect(layout.toDeclaration()).toEqual({ "left-side": ["navigation"], "right-side": [{ toc: { depth: 3 } }] });
    expect(DocumentLayout.parse(layout.toDeclaration()).getValue().placements()).toEqual(layout.placements());
  });

  it("treats a missing declaration and an empty map as an empty layout", () => {
    expect(DocumentLayout.parse(undefined).getValue().placements()).toEqual([]);
    expect(DocumentLayout.parse({}).getValue().toDeclaration()).toEqual({});
    expect(DocumentLayout.parse({ "left-side": [] }).getValue().placements()).toEqual([]);
  });

  it("rejects malformed declarations naming the region", () => {
    const notAMap = DocumentLayout.parse(["navigation"]);
    const badEntries = DocumentLayout.parse({
      "left-side": [42],
      "right-side": { toc: {}, extra: {} },
      footer: { links: "two" },
      "header-bottom": [""],
    });

    expect(notAMap.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    expect(badEntries.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    expect((badEntries.getError() as InvalidDocumentLayoutError).issues.map((issue) => issue.region)).toEqual([
      "left-side",
      "right-side",
      "footer",
      "header-bottom",
    ]);
  });

  it("renders the frontmatter block from the declaration", () => {
    const yaml = DocumentLayout.parse({ "left-side": "navigation" }).getValue().toFrontmatterYaml();

    expect(yaml).toBe("layout:\n  left-side:\n    - navigation\n");
    expect(DocumentLayout.parse({}).getValue().toFrontmatterYaml()).toBe("layout: {}\n");
  });

  it("does not share props with the caller", () => {
    const props = { depth: 3 };
    const layout = DocumentLayout.parse({ "right-side": { toc: props } }).getValue();
    props.depth = 9;

    expect(layout.placements()[0].props).toEqual({ depth: 3 });
  });
});
```

- [ ] **Step 3: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/domain/layout/DocumentLayout.test.ts`
Expected: FAIL, `Failed to resolve import "./DocumentLayout"`.

- [ ] **Step 4: Implementar `DocumentLayout`**

`src/documents/server/domain/layout/DocumentLayout.ts`:

```ts
import { stringify } from "yaml";
import { Result } from "../../../../shared/domain/Result";
import { InvalidDocumentLayoutError, type DocumentLayoutIssue } from "../errors";

/** Una pieza como la escribe el autor: su nombre, o un mapa de una entrada `{ nombre: props }`. */
export type LayoutPieceEntry = string | Record<string, Record<string, unknown>>;

/**
 * La declaración `layout` del frontmatter, en la forma del autor y siempre con listas. Es dato plano
 * (apto para JSON y `structuredClone`): así viaja en los metadatos, la API y el editor.
 */
export type LayoutDeclaration = Record<string, LayoutPieceEntry[]>;

/** Una pieza ubicada en una región, con sus props sin interpretar. */
export interface LayoutPlacement {
  region: string;
  name: string;
  props: Record<string, unknown>;
}

interface LayoutPieceRef {
  name: string;
  props: Record<string, unknown>;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);

/** La referencia normalizada, o el motivo por el que no lo es. */
function toRef(entry: unknown): LayoutPieceRef | { problem: string; name?: string } {
  if (typeof entry === "string") {
    const name = entry.trim();
    return name ? { name, props: {} } : { problem: "una pieza no puede tener nombre vacío" };
  }
  if (isPlainObject(entry)) {
    const keys = Object.keys(entry);
    if (keys.length !== 1) {
      return { problem: "una pieza con props se escribe como un mapa de una sola entrada: { nombre: { …props } }" };
    }
    const name = keys[0].trim();
    const props = entry[keys[0]] ?? {};
    if (!name) return { problem: "una pieza no puede tener nombre vacío" };
    if (!isPlainObject(props)) return { name, problem: `los props de "${name}" deben ser un mapa` };
    return { name, props: structuredClone(props) };
  }
  return { problem: "cada pieza es un nombre o un mapa { nombre: { …props } }" };
}

/**
 * Qué pieza ocupa cada región del layout según el documento. Solo valida la forma: qué regiones y
 * piezas existen lo decide el registro de `layouts`. Una región ausente está vacía.
 */
export class DocumentLayout {
  private constructor(private readonly regions: ReadonlyMap<string, readonly LayoutPieceRef[]>) {}

  static empty(): DocumentLayout {
    return new DocumentLayout(new Map());
  }

  static parse(value: unknown): Result<InvalidDocumentLayoutError, DocumentLayout> {
    if (value === undefined || value === null) return Result.ok(DocumentLayout.empty());
    if (!isPlainObject(value)) {
      return Result.fail(
        new InvalidDocumentLayoutError([{ region: "", name: "", message: "`layout` debe ser un mapa de región a piezas" }]),
      );
    }

    const issues: DocumentLayoutIssue[] = [];
    const regions = new Map<string, LayoutPieceRef[]>();
    for (const [region, raw] of Object.entries(value)) {
      const refs: LayoutPieceRef[] = [];
      for (const entry of Array.isArray(raw) ? raw : [raw]) {
        const ref = toRef(entry);
        if ("problem" in ref) issues.push({ region, name: ref.name ?? "", message: ref.problem });
        else refs.push(ref);
      }
      regions.set(region, refs);
    }
    if (issues.length > 0) return Result.fail(new InvalidDocumentLayoutError(issues));
    return Result.ok(new DocumentLayout(regions));
  }

  /** La declaración en la forma del autor, con listas en todas las regiones. */
  toDeclaration(): LayoutDeclaration {
    const declaration: LayoutDeclaration = {};
    for (const [region, refs] of this.regions) {
      declaration[region] = refs.map(({ name, props }) =>
        Object.keys(props).length === 0 ? name : { [name]: structuredClone(props) },
      );
    }
    return declaration;
  }

  /** Las piezas en orden de región y de declaración. */
  placements(): LayoutPlacement[] {
    return [...this.regions].flatMap(([region, refs]) =>
      refs.map(({ name, props }) => ({ region, name, props: structuredClone(props) })),
    );
  }

  /** El bloque `layout:` del frontmatter, terminado en salto de línea. */
  toFrontmatterYaml(): string {
    return stringify({ layout: this.toDeclaration() });
  }
}
```

- [ ] **Step 5: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents/server/domain/layout/DocumentLayout.test.ts`
Expected: PASS (6 tests). Si `toFrontmatterYaml` difiere solo en el estilo de `yaml` (p. ej. sangría de listas), ajusta la expectativa al resultado real de `stringify`, no la implementación: lo importante es que se vuelva a leer igual.

- [ ] **Step 6: Commit**

```bash
git add src/documents/server/domain/layout src/documents/server/domain/errors.ts
git commit -m "feat(documents): DocumentLayout, la declaración de regiones del documento

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `Document` guarda, conserva y escribe el layout

**Files:**
- Modify: `src/documents/server/domain/types.ts:3-24`
- Modify: `src/documents/server/domain/Document.ts` (plantilla, constructor, `redacted`, `toDocumentMetadata`, nuevo `getLayout`)
- Test: `src/documents/server/domain/Document.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

Agregar a `src/documents/server/domain/Document.test.ts` (dentro de `describe("Document")`; importar `FrontmatterParser` de `../infraestructure/parse/FrontmatterParser`):

```ts
  const withLayout = (layout?: Record<string, unknown>) =>
    Document.create(
      "guides/cache",
      {
        id: "guide-cache",
        title: "Cache guide",
        description: "d",
        createdAt: new Date("2026-11-22T00:00:00.000Z"),
        updatedAt: new Date("2026-11-22T00:00:00.000Z"),
        secured: true,
        ...(layout ? { layout: layout as never } : {}),
      },
      "# Cache",
    ).getValue();

  it("exposes its layout as placements and an empty one when it declares none", () => {
    expect(withLayout({ "left-side": ["navigation"] }).getLayout().placements()).toEqual([
      { region: "left-side", name: "navigation", props: {} },
    ]);
    expect(withLayout().getLayout().placements()).toEqual([]);
  });

  it("keeps the layout when redacted, moved or protected", () => {
    const document = withLayout({ "left-side": ["navigation"] });
    const expected = { "left-side": ["navigation"] };

    expect(document.redacted().getMetadata().layout).toEqual(expected);
    expect(document.moveTo("other").getValue().getMetadata().layout).toEqual(expected);
    expect(document.withSecured(false, new Date()).getValue().getMetadata().layout).toEqual(expected);
  });

  it("writes the layout into a regenerated frontmatter that reads back the same", () => {
    const document = withLayout({ "right-side": [{ toc: { depth: 3 } }] });

    const reread = FrontmatterParser.parseFrontmatter(`${document.getRawFrontmatter()}# Cache`).data;

    expect(reread.layout).toEqual({ "right-side": [{ toc: { depth: 3 } }] });
    expect(withLayout().getRawFrontmatter()).not.toContain("layout");
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/domain/Document.test.ts`
Expected: FAIL, `document.getLayout is not a function` / `layout` undefined.

- [ ] **Step 3: Implementar**

En `types.ts`, importar el tipo y agregar el campo al final de `DocumentMetadata`:

```ts
import type { LayoutDeclaration } from "./layout/DocumentLayout";
// …
  position?: number;
  /** Qué pieza ocupa cada región del layout (forma del autor). Ausente: ninguna región. */
  layout?: LayoutDeclaration;
}
```

En `Document.ts`:

1. Importar `import { DocumentLayout } from "./layout/DocumentLayout";`.
2. Plantilla (líneas 13-24): agregar el marcador antes del cierre:

```ts
const NEW_DOCUMENT_TEMPLATE = `---
id: "<%= id %>"
title: "<%= title %>"
description: "<%= description %>"
createdAt: <%= createdAt %>
updatedAt: <%= updatedAt %>
<%= ownerLine %>author: "<%= author %>"
tags: []
draft: false
<%= nanobookLine %>position: 0
<%= layoutBlock %>---
`;
```

3. En el constructor, en el objeto que va a `toDocumentMetadata`, agregar `layout: overrides.layout,` después de `position`. En los valores de `interpolateTemplate`, agregar:

```ts
        layoutBlock: this.metadata.layout === undefined
          ? ""
          : this.getLayout().toFrontmatterYaml(),
```

4. En `redacted()`, agregar `layout: this.metadata.layout,` después de `nanobook`, y actualizar el comentario: «…y la estructura (posición, borrador, raíz de nanobook, layout)…».
5. En `toDocumentMetadata`, agregar al final del objeto:

```ts
      layout: data.layout === undefined ? undefined : structuredClone(data.layout),
```

6. Agregar el método junto a los demás getters:

```ts
  /** Su layout como objeto de valor; vacío si no declara ninguno o si lo guardado no se puede leer. */
  getLayout(): DocumentLayout {
    const parsed = DocumentLayout.parse(this.metadata.layout);
    return parsed.isSuccess ? parsed.getValue() : DocumentLayout.empty();
  }
```

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents/server/domain`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/documents/server/domain
git commit -m "feat(documents): el documento guarda su layout y lo conserva al redactarse

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Persistencia del layout

**Files:**
- Modify: `src/documents/server/domain/hash.ts:9-23`
- Modify: `src/documents/server/infraestructure/repository/DrizzleContentRepository.ts` (`mapRow`)
- Modify: `src/documents/server/infraestructure/cache/VercelDocumentSourceCache.ts:26`
- Test: `src/documents/server/infraestructure/repository/DrizzleContentRepository.write.test.ts`
- Test: `src/documents/server/infraestructure/cache/VercelDocumentSourceCache.test.ts` (si fija el namespace)

- [ ] **Step 1: Escribir las pruebas que fallan**

Agregar a `DrizzleContentRepository.write.test.ts`, dentro del `describe` (`vi` desde `vitest`):

```ts
  it("stores the layout and reads it back", async () => {
    const document = Document.create("intro", {
      id: "a1",
      title: "Intro",
      description: "d",
      author: "A",
      ownerId: "owner-1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      layout: { "left-side": ["navigation"], footer: [] },
    }, "# body").getValue();
    await repository.create("book-a", document);

    const read = (await repository.getById("book-a", "a1")).getValue();

    expect(read?.getMetadata().layout).toEqual({ "left-side": ["navigation"], footer: [] });
  });

  it("ignores an unreadable stored layout with a warning instead of failing", async () => {
    await repository.create("book-a", make("intro", "a1"));
    await connection.db.run(
      sql`UPDATE document SET metadata_json = json_set(metadata_json, '$.layout', json('[1]')) WHERE id = 'a1'`,
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const read = await repository.getById("book-a", "a1");

    expect(read.isSuccess).toBe(true);
    expect(read.getValue()?.getMetadata().layout).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/infraestructure/repository`
Expected: FAIL; la primera devuelve `layout` `undefined` (lo descarta `serializeMetadata`).

- [ ] **Step 3: Implementar**

`hash.ts`, en `serializeMetadata`, agregar después de `author`:

```ts
    layout: metadata.layout,
```

`DrizzleContentRepository.ts`: importar `import { DocumentLayout } from "../../domain/layout/DocumentLayout";` y, en `mapRow`, reemplazar el bloque del `try` por:

```ts
    try {
      const parsed = JSON.parse(row.metadataJson) as DocumentMetadata;
      metadata = {
        ...parsed,
        id: row.id,
        title: row.title,
        description: row.description,
        ownerId: row.ownerId ?? undefined,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        author: parsed.author ?? "Nanobook",
        layout: this.storedLayout(row.id, parsed.layout),
      };
    }
```

y agregar el método privado:

```ts
  /** Tolerante: un layout guardado que no se puede leer se descarta con un aviso; no rompe la lectura. */
  private storedLayout(documentId: string, value: unknown) {
    if (value === undefined) return undefined;
    const layout = DocumentLayout.parse(value);
    if (layout.isSuccess) return layout.getValue().toDeclaration();
    console.warn(`Documento ${documentId}: se ignora el layout guardado. ${layout.getError().message}`);
    return undefined;
  }
```

`VercelDocumentSourceCache.ts:26`: `namespace: "document:v3",`. Si `VercelDocumentSourceCache.test.ts` espera `"document:v2"`, actualízala. Actualiza también la mención en `src/documents/README.md` (`namespace \`document:v2\`` → `document:v3`).

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents/server`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/documents
git commit -m "feat(documents): el layout se guarda con los metadatos y se lee de forma tolerante

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Registro de piezas y validación en `layouts`

**Files:**
- Create: `src/layouts/pieces/regions.ts`, `LayoutPieceRegistry.ts`, `validateLayout.ts`, `PageRegions.ts`, `loadLayoutPiece.ts`, `index.ts`
- Create: `src/layouts/pieces/LayoutPieceRegistry.test.ts`, `validateLayout.test.ts`
- Modify: `src/layouts/regions/LayoutRegions.ts` (importa las regiones de `pieces/regions.ts` hasta la Task 13)

- [ ] **Step 1: Mover las regiones**

Crear `src/layouts/pieces/regions.ts` con el comentario largo del contrato de las regiones y `LAYOUT_REGION_CARDINALITY`, `LayoutRegionName` y `LAYOUT_REGIONS`, copiados tal cual de `src/layouts/regions/LayoutRegions.ts:1-48`. Cambia solo la primera frase del comentario: «Huecos con nombre que el layout reserva para piezas de otros módulos. Cada documento declara qué pieza ocupa cada uno; el registro de piezas dice cuáles existen y dónde pueden ir.» y en «Contrato común», reemplaza «Recibe un solo prop, `context`…» por «Recibe sus props validados y `context`: lo que la página sabe de la ruta…». Agrega:

```ts
export function isLayoutRegion(value: string): value is LayoutRegionName {
  return Object.hasOwn(LAYOUT_REGION_CARDINALITY, value);
}
```

En `src/layouts/regions/LayoutRegions.ts`, borra esas definiciones y reexpórtalas: `export { LAYOUT_REGION_CARDINALITY, LAYOUT_REGIONS, type LayoutRegionName } from "../pieces/regions";` (y usa esos nombres importados dentro del archivo). Run: `npx vitest run src/layouts` → PASS (sin cambios de comportamiento).

- [ ] **Step 2: Escribir las pruebas del registro**

`src/layouts/pieces/LayoutPieceRegistry.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry, type LayoutPieceDefinition } from "./LayoutPieceRegistry";

const piece = (overrides: Partial<LayoutPieceDefinition> = {}): LayoutPieceDefinition => ({
  name: "toc",
  component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro",
  regions: ["right-side"],
  props: z.object({}).strict(),
  ...overrides,
});

describe("createLayoutPieceRegistry", () => {
  it("finds registered pieces by name, in registration order", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([piece(), piece({ name: "navigation", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro" })]);

    expect(registry.find("toc")?.regions).toEqual(["right-side"]);
    expect(registry.pieces.map((definition) => definition.name)).toEqual(["toc", "navigation"]);
    expect(registry.find("missing")).toBeUndefined();
  });

  it.each([
    ["an invalid name", piece({ name: "Toc!" }), /Nombre de pieza inválido/],
    ["a component outside a module's components", piece({ component: "/src/layouts/Layout.astro" }), /debe vivir en/],
    ["an unknown region", piece({ regions: ["sidebar" as never] }), /Región de layout desconocida/],
    ["no regions", piece({ regions: [] }), /al menos una región/],
  ])("refuses %s", (_case, definition, message) => {
    expect(() => createLayoutPieceRegistry().register([definition])).toThrow(message);
  });

  it("refuses a duplicate name and then registers none of the batch", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([piece()]);

    expect(() =>
      registry.register([piece({ name: "breadcrumb", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro" }), piece()]),
    ).toThrow(/Pieza duplicada "toc"/);
    expect(registry.find("breadcrumb")).toBeUndefined();
  });
});
```

- [ ] **Step 3: Ejecutar y ver que fallan**

Run: `npx vitest run src/layouts/pieces/LayoutPieceRegistry.test.ts`
Expected: FAIL, no existe el módulo.

- [ ] **Step 4: Implementar el registro**

`src/layouts/pieces/LayoutPieceRegistry.ts`:

```ts
import type { ZodType } from "zod";
import { isLayoutRegion, type LayoutRegionName } from "./regions";

/**
 * Una pieza que un módulo compuesto ofrece para las regiones del layout. Como un bloque de `rendering`:
 * el documento la nombra, el registro dice dónde puede ir y valida sus props, y el layout la carga al
 * usarla. La ruta es texto (no un import) para que el registro no arrastre componentes.
 */
export interface LayoutPieceDefinition {
  readonly name: string;
  /** `/src/<módulo>/browser/components/<Pieza>/<Pieza>.astro`. */
  readonly component: string;
  /** Regiones donde el autor puede ubicarla. */
  readonly regions: readonly LayoutRegionName[];
  /** Valida los props que escribe el autor. */
  readonly props: ZodType<unknown>;
  /** Nombre del contenido, para el disparador y el cierre del panel lateral (p. ej. «Navegación»). */
  readonly label?: string;
}

export interface LayoutPieceRegistry {
  readonly pieces: readonly LayoutPieceDefinition[];
  find(name: string): LayoutPieceDefinition | undefined;
  /**
   * Registra piezas. Cada módulo registra las suyas al componerse. Falla, nombrando la pieza, si el nombre
   * no es válido o se repite, si la ruta no tiene la forma esperada o si una región no existe; en ese
   * caso no registra ninguna.
   */
  register(definitions: readonly LayoutPieceDefinition[]): void;
}

const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;
const COMPONENT_PATH = /^\/src\/[^/]+\/browser\/components\/[^/]+\/[^/]+\.astro$/;

export function createLayoutPieceRegistry(): LayoutPieceRegistry {
  const byName = new Map<string, LayoutPieceDefinition>();

  return {
    get pieces() {
      return [...byName.values()];
    },
    find: (name) => byName.get(name),
    register(definitions) {
      const next = new Map(byName);
      for (const definition of definitions) {
        const { name, component, regions } = definition;
        if (!NAME_PATTERN.test(name)) throw new Error(`Nombre de pieza inválido "${name}": debe cumplir ${NAME_PATTERN}`);
        if (!COMPONENT_PATH.test(component)) {
          throw new Error(`La pieza "${name}" debe vivir en /src/<módulo>/browser/components/<Pieza>/: ${component}`);
        }
        if (regions.length === 0) throw new Error(`La pieza "${name}" debe admitir al menos una región`);
        const unknown = regions.find((region) => !isLayoutRegion(region));
        if (unknown) throw new Error(`Región de layout desconocida "${unknown}" en la pieza "${name}"`);
        if (next.has(name)) throw new Error(`Pieza duplicada "${name}"`);
        next.set(name, definition);
      }
      byName.clear();
      for (const [name, definition] of next) byName.set(name, definition);
    },
  };
}
```

Run: `npx vitest run src/layouts/pieces/LayoutPieceRegistry.test.ts` → PASS.

- [ ] **Step 5: Escribir las pruebas de la validación**

`src/layouts/pieces/validateLayout.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { validateLayout } from "./validateLayout";

function registry() {
  const pieces = createLayoutPieceRegistry();
  pieces.register([
    { name: "breadcrumb", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro", regions: ["header-bottom"], props: z.object({}).strict() },
    { name: "navigation", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro", regions: ["left-side", "right-side"], props: z.object({}).strict(), label: "Navegación" },
    { name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", regions: ["right-side"], props: z.object({ depth: z.number().int().optional() }).strict() },
  ]);
  return pieces;
}

describe("validateLayout", () => {
  it("places valid pieces with their component, parsed props and label", () => {
    const { pieces, issues } = validateLayout(registry(), [
      { region: "left-side", name: "navigation", props: {} },
      { region: "right-side", name: "toc", props: { depth: 2 } },
    ]);

    expect(issues).toEqual([]);
    expect(pieces).toEqual([
      { region: "left-side", name: "navigation", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro", props: {}, label: "Navegación" },
      { region: "right-side", name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", props: { depth: 2 }, label: undefined },
    ]);
  });

  it("reports each kind of problem and skips those pieces", () => {
    const { pieces, issues } = validateLayout(registry(), [
      { region: "sidebar", name: "navigation", props: {} },
      { region: "left-side", name: "ghost", props: {} },
      { region: "left-side", name: "breadcrumb", props: {} },
      { region: "right-side", name: "toc", props: { depth: "two" } },
      { region: "left-side", name: "navigation", props: {} },
      { region: "left-side", name: "navigation", props: {} },
    ]);

    expect(issues.map((issue) => issue.kind)).toEqual([
      "unknown-region",
      "unknown-piece",
      "region-not-allowed",
      "invalid-props",
      "cardinality-exceeded",
    ]);
    expect(pieces.map((piece) => `${piece.region}:${piece.name}`)).toEqual(["left-side:navigation"]);
  });

  it("allows several pieces in a region that admits many", () => {
    const pieces = createLayoutPieceRegistry();
    pieces.register([
      { name: "a", component: "/src/x/browser/components/A/A.astro", regions: ["footer"], props: z.object({}) },
      { name: "b", component: "/src/x/browser/components/B/B.astro", regions: ["footer"], props: z.object({}) },
    ]);

    const result = validateLayout(pieces, [
      { region: "footer", name: "a", props: {} },
      { region: "footer", name: "b", props: {} },
    ]);

    expect(result.issues).toEqual([]);
    expect(result.pieces).toHaveLength(2);
  });
});
```

- [ ] **Step 6: Ejecutar y ver que fallan**

Run: `npx vitest run src/layouts/pieces/validateLayout.test.ts`
Expected: FAIL, no existe el módulo.

- [ ] **Step 7: Implementar la validación, las regiones de página y la carga**

`src/layouts/pieces/validateLayout.ts`:

```ts
import type { LayoutPieceRegistry } from "./LayoutPieceRegistry";
import { LAYOUT_REGIONS, LAYOUT_REGION_CARDINALITY, isLayoutRegion, type LayoutRegionName } from "./regions";

/** Una pieza que pide el documento, tal como la escribió. */
export interface LayoutPlacementInput {
  region: string;
  name: string;
  props: Record<string, unknown>;
}

/** Una pieza lista para dibujarse: existe, va en una región que admite y sus props validan. */
export interface PlacedLayoutPiece {
  region: LayoutRegionName;
  name: string;
  component: string;
  props: Record<string, unknown>;
  label?: string;
}

export type LayoutIssueKind =
  | "unknown-region"
  | "unknown-piece"
  | "region-not-allowed"
  | "invalid-props"
  | "cardinality-exceeded";

export interface LayoutIssue {
  region: string;
  name: string;
  kind: LayoutIssueKind;
  message: string;
}

/** Contrasta lo que pide el documento con el registro. Función pura: no lanza nunca. */
export function validateLayout(
  registry: LayoutPieceRegistry,
  placements: readonly LayoutPlacementInput[],
): { pieces: PlacedLayoutPiece[]; issues: LayoutIssue[] } {
  const pieces: PlacedLayoutPiece[] = [];
  const issues: LayoutIssue[] = [];
  const issue = (placement: LayoutPlacementInput, kind: LayoutIssueKind, message: string) =>
    issues.push({ region: placement.region, name: placement.name, kind, message });

  for (const placement of placements) {
    const { region, name, props } = placement;
    if (!isLayoutRegion(region)) {
      issue(placement, "unknown-region", `la región "${region}" no existe; regiones: ${LAYOUT_REGIONS.join(", ")}`);
      continue;
    }
    const definition = registry.find(name);
    if (!definition) {
      const known = registry.pieces.map((piece) => piece.name).join(", ") || "ninguna";
      issue(placement, "unknown-piece", `la pieza "${name}" no existe; piezas: ${known}`);
      continue;
    }
    if (!definition.regions.includes(region)) {
      issue(placement, "region-not-allowed", `"${name}" solo puede ir en: ${definition.regions.join(", ")}`);
      continue;
    }
    const parsed = definition.props.safeParse(props);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((problem) => `${problem.path.join(".") || "props"}: ${problem.message}`).join("; ");
      issue(placement, "invalid-props", `props de "${name}" inválidos: ${detail}`);
      continue;
    }
    if (LAYOUT_REGION_CARDINALITY[region] === "one" && pieces.some((piece) => piece.region === region)) {
      issue(placement, "cardinality-exceeded", `la región "${region}" admite una sola pieza`);
      continue;
    }
    pieces.push({
      region,
      name,
      component: definition.component,
      props: parsed.data as Record<string, unknown>,
      label: definition.label,
    });
  }
  return { pieces, issues };
}
```

`src/layouts/pieces/PageRegions.ts`:

```ts
import type { LayoutRegionName } from "./regions";
import type { PlacedLayoutPiece } from "./validateLayout";

/** Lo que el layout de una página necesita para dibujar sus regiones. */
export interface PageRegions {
  /** Lo que la página sabe de la ruta; opaco para el layout, cada pieza lo recibe como `context`. */
  readonly context: unknown;
  piecesFor(region: LayoutRegionName): readonly PlacedLayoutPiece[];
  /** Nombre del contenido de la región: el de su primera pieza que lo da. */
  labelFor(region: LayoutRegionName): string | undefined;
}

export function createPageRegions(pieces: readonly PlacedLayoutPiece[], context: unknown): PageRegions {
  return {
    context,
    piecesFor: (region) => pieces.filter((piece) => piece.region === region),
    labelFor: (region) => pieces.find((piece) => piece.region === region && piece.label)?.label,
  };
}
```

`src/layouts/pieces/loadLayoutPiece.ts`: copiar `src/layouts/regions/loadLayoutPiece.ts` tal cual (la Task 13 borra el original).

`src/layouts/pieces/index.ts`:

```ts
export { LAYOUT_REGIONS, LAYOUT_REGION_CARDINALITY, isLayoutRegion, type LayoutRegionName } from "./regions";
export { createLayoutPieceRegistry, type LayoutPieceDefinition, type LayoutPieceRegistry } from "./LayoutPieceRegistry";
export { validateLayout, type LayoutIssue, type LayoutIssueKind, type LayoutPlacementInput, type PlacedLayoutPiece } from "./validateLayout";
export { createPageRegions, type PageRegions } from "./PageRegions";
```

(`loadLayoutPiece` no se exporta desde el índice: usa `import.meta.glob` y solo lo importan los `.astro` del layout.)

- [ ] **Step 8: Ejecutar y ver que pasan**

Run: `npx vitest run src/layouts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/layouts
git commit -m "feat(layouts): registro de piezas con nombre y validación de las colocaciones

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Definiciones de las piezas de `navigation` y `documents`

**Files:**
- Create: `src/navigation/server/layoutPieces.ts`, `src/documents/server/layoutPieces.ts`
- Create: `src/layouts/pieces/registeredPieces.test.ts`
- Modify: `src/navigation/server/index.ts`, `src/documents/server/index.ts` (exportar)

- [ ] **Step 1: Escribir la prueba que falla**

`src/layouts/pieces/registeredPieces.test.ts`:

```ts
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { navigationLayoutPieces } from "../../navigation/server/layoutPieces";
import { documentsLayoutPieces } from "../../documents/server/layoutPieces";

describe("pieces offered by the composed modules", () => {
  it("register together and point to components that exist", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([...navigationLayoutPieces, ...documentsLayoutPieces]);

    expect(registry.pieces.map((piece) => piece.name)).toEqual(["breadcrumb", "navigation", "toc"]);
    for (const piece of registry.pieces) expect(existsSync(`.${piece.component}`)).toBe(true);
  });

  it("accept no props", () => {
    for (const piece of [...navigationLayoutPieces, ...documentsLayoutPieces]) {
      expect(piece.props.safeParse({}).success).toBe(true);
      expect(piece.props.safeParse({ depth: 3 }).success).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run src/layouts/pieces/registeredPieces.test.ts`
Expected: FAIL, no existen los módulos.

- [ ] **Step 3: Implementar**

`src/navigation/server/layoutPieces.ts`:

```ts
import { z } from "zod";
import type { LayoutPieceDefinition } from "../../layouts/pieces";

const noProps = z.object({}).strict();

/**
 * Piezas que ofrece `navigation` a las regiones del layout; el documento decide dónde van. Viven en el
 * servidor (llevan esquemas zod) y no en `browser/index.ts`, que también carga el Worker de la vista previa.
 */
export const navigationLayoutPieces: readonly LayoutPieceDefinition[] = [
  {
    name: "breadcrumb",
    component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro",
    regions: ["header-bottom"],
    props: noProps,
  },
  {
    name: "navigation",
    component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro",
    regions: ["left-side", "right-side"],
    props: noProps,
    label: "Navegación",
  },
];
```

`src/documents/server/layoutPieces.ts`:

```ts
import { z } from "zod";
import type { LayoutPieceDefinition } from "../../layouts/pieces";

/** Piezas que ofrece `documents` a las regiones del layout: la tabla de contenidos lee los títulos del contexto. */
export const documentsLayoutPieces: readonly LayoutPieceDefinition[] = [
  {
    name: "toc",
    component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro",
    regions: ["left-side", "right-side"],
    props: z.object({}).strict(),
    label: "En esta página",
  },
];
```

Exportar: en `src/navigation/server/index.ts` agregar `export { navigationLayoutPieces } from "./layoutPieces";`; en `src/documents/server/index.ts` agregar `export { documentsLayoutPieces } from "./layoutPieces";`.

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/layouts src/navigation`
Expected: PASS (incluido `navigation/boundary.test.ts`).

- [ ] **Step 5: Commit**

```bash
git add src/layouts/pieces/registeredPieces.test.ts src/navigation/server src/documents/server/layoutPieces.ts src/documents/server/index.ts
git commit -m "feat(navigation,documents): piezas de layout con nombre (breadcrumb, navigation, toc)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Puerto de validación y mapeo del error

**Files:**
- Create: `src/documents/server/domain/ports/LayoutValidator.ts`
- Create: `src/documents/server/application/layout/checkLayout.ts`, `checkLayout.test.ts`
- Create: `src/documents/server/infraestructure/rest/utils.test.ts`
- Modify: `src/documents/server/infraestructure/rest/utils.ts` (`handleServiceError`)
- Modify: `src/documents/server/infraestructure/agents/documentToolErrors.ts`
- Test: `src/documents/server/infraestructure/agents/documentToolErrors.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

`src/documents/server/application/layout/checkLayout.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { InvalidDocumentLayoutError } from "../../domain/errors";
import { checkLayout } from "./checkLayout";

describe("checkLayout", () => {
  it("returns the declaration in the author's form when it is well formed and valid", () => {
    const result = checkLayout({ "left-side": "navigation" }, () => []);

    expect(result.getValue()).toEqual({ "left-side": ["navigation"] });
  });

  it("fails on a malformed declaration without asking the validator", () => {
    let asked = false;
    const result = checkLayout("navigation", () => ((asked = true), []));

    expect(result.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    expect(asked).toBe(false);
  });

  it("fails with the validator's issues", () => {
    const result = checkLayout({ "left-side": "ghost" }, (placements) =>
      placements.map(({ region, name }) => ({ region, name, message: "no existe" })),
    );

    expect((result.getError() as InvalidDocumentLayoutError).issues).toEqual([
      { region: "left-side", name: "ghost", message: "no existe" },
    ]);
  });
});
```

`src/documents/server/infraestructure/rest/utils.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { InvalidDocumentLayoutError } from "../../domain/errors";
import { handleServiceError } from "./utils";

describe("handleServiceError", () => {
  it("answers an invalid layout with 422 and its issues", async () => {
    const issues = [{ region: "left-side", name: "ghost", message: "no existe" }];

    const response = handleServiceError(new InvalidDocumentLayoutError(issues));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ issues });
  });
});
```

En `documentToolErrors.test.ts`, agregar (siguiendo el estilo del archivo):

```ts
  it("tells the agent which pieces of the layout are wrong", () => {
    const error = translateDocumentToolError(
      new InvalidDocumentLayoutError([{ region: "left-side", name: "ghost", message: "no existe" }]),
    );

    expect(error?.code).toBe(422);
    expect(error?.message).toContain("left-side · ghost: no existe");
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/application/layout src/documents/server/infraestructure/rest/utils.test.ts src/documents/server/infraestructure/agents/documentToolErrors.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`src/documents/server/domain/ports/LayoutValidator.ts`:

```ts
import type { DocumentLayoutIssue } from "../errors";
import type { LayoutPlacement } from "../layout/DocumentLayout";

/**
 * Contrasta las piezas que pide un documento con las que existen. `documents` no conoce el registro de
 * piezas: lo arma la composición (`Application`) con el de `layouts`.
 */
export type LayoutValidator = (placements: readonly LayoutPlacement[]) => readonly DocumentLayoutIssue[];
```

`src/documents/server/application/layout/checkLayout.ts`:

```ts
import { Result } from "../../../../shared/domain/Result";
import { InvalidDocumentLayoutError } from "../../domain/errors";
import { DocumentLayout, type LayoutDeclaration } from "../../domain/layout/DocumentLayout";
import type { LayoutValidator } from "../../domain/ports/LayoutValidator";

/** Estricto, para escribir: la forma primero y luego las piezas contra el registro. */
export function checkLayout(
  value: unknown,
  validate: LayoutValidator,
): Result<InvalidDocumentLayoutError, LayoutDeclaration> {
  const parsed = DocumentLayout.parse(value);
  if (!parsed.isSuccess) return Result.fail(parsed.getError());
  const issues = validate(parsed.getValue().placements());
  if (issues.length > 0) return Result.fail(new InvalidDocumentLayoutError(issues));
  return Result.ok(parsed.getValue().toDeclaration());
}
```

`utils.ts`: importar `InvalidDocumentLayoutError` y, antes del bloque de 400, agregar:

```ts
  if (error instanceof InvalidDocumentLayoutError) {
    return jsonResponse({ error: error.message, issues: error.issues }, 422);
  }
```

`documentToolErrors.ts`: importar `InvalidDocumentLayoutError` y, al principio de `documentToolError`:

```ts
  if (error instanceof InvalidDocumentLayoutError) {
    return new AgentToolError(422, `${error.message}. Consulta get_guide (tema layout) para ver las piezas y sus regiones.`);
  }
```

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents/server`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/documents/server
git commit -m "feat(documents): validación del layout al escribir y su error por HTTP y para agentes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: `UpdateDocument` conserva el layout al omitirlo

**Files:**
- Modify: `src/documents/server/application/dto/DocumentInput.ts`
- Modify: `src/documents/server/application/UpdateDocument.ts`
- Test: `src/documents/server/application/UpdateDocument.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

Agregar a `UpdateDocument.test.ts` (importar `InvalidDocumentLayoutError` de `../domain/errors`, `type LayoutDeclaration` de `../domain/layout/DocumentLayout` y `type LayoutValidator` de `../domain/ports/LayoutValidator`; los tipos explícitos hacen falta porque `astro check` también revisa las pruebas):

```ts
  describe("layout", () => {
    const repositoryWith = (layout?: LayoutDeclaration) =>
      createRepository({ getById: vi.fn().mockResolvedValue(Result.ok(stored("intro", layout ? { layout } : {}))) });
    const update = (repository: ReturnType<typeof createRepository>, input: object, validate: LayoutValidator = () => []) =>
      new UpdateDocument(repository, createEventBus(), allowAllAuthorizer(), validate).execute("book-a", edit(input), "writer");

    it("keeps the stored layout when the edit leaves it out", async () => {
      const repository = repositoryWith({ "left-side": ["navigation"] });

      await update(repository, {});

      expect(savedUpdates(repository)[0].document.getMetadata().layout).toEqual({ "left-side": ["navigation"] });
    });

    it("replaces it with the one in the edit, and an empty map clears it", async () => {
      const replaced = repositoryWith({ "left-side": ["navigation"] });
      const cleared = repositoryWith({ "left-side": ["navigation"] });

      await update(replaced, { layout: { "right-side": "toc" } });
      await update(cleared, { layout: {} });

      expect(savedUpdates(replaced)[0].document.getMetadata().layout).toEqual({ "right-side": ["toc"] });
      expect(savedUpdates(cleared)[0].document.getMetadata().layout).toEqual({});
    });

    it("rejects an invalid layout without saving", async () => {
      const repository = repositoryWith();

      const result = await update(repository, { layout: { "left-side": "ghost" } }, () => [
        { region: "left-side", name: "ghost", message: "no existe" },
      ]);

      expect(result.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
      expect(repository.updateMany).not.toHaveBeenCalled();
    });
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/application/UpdateDocument.test.ts`
Expected: FAIL (`layout` no se guarda; el cuarto argumento no existe).

- [ ] **Step 3: Implementar**

`DocumentInput.ts`, agregar al final:

```ts
  /**
   * Declaración `layout` tal como llega (se valida al escribir). Ausente al actualizar: se conserva la
   * guardada; `{}` la vacía.
   */
  layout?: unknown;
```

`UpdateDocument.ts`:

1. Importar `import type { LayoutValidator } from "../domain/ports/LayoutValidator";` y `import { checkLayout } from "./layout/checkLayout";`.
2. Constructor:

```ts
  constructor(
    private contentRepository: ContentRepository,
    private eventBus: EventBus,
    private authorizer: Authorizer,
    /** Sin registro de piezas (pruebas) todo layout bien formado es válido. */
    private validateLayout: LayoutValidator = () => [],
  ) {}
```

3. Después de `const existingMetadata = existing.getMetadata();`:

```ts
    const layout = input.layout === undefined
      ? Result.ok(existingMetadata.layout)
      : checkLayout(input.layout, this.validateLayout);
    if (!layout.isSuccess) return Result.fail(layout.getError());
```

4. En el objeto de `Document.create`, agregar `layout: layout.getValue(),` después de `position: input.position,`.

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents/server/application`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/documents/server/application
git commit -m "feat(documents): actualizar un documento conserva su layout si la edición no lo trae

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: `CreateDocument` copia el layout del padre o el por defecto

**Files:**
- Modify: `src/documents/server/application/CreateDocument.ts`
- Modify: `src/documents/server/application/test/factories.ts` (`createDocument` reenvía `layout`)
- Test: `src/documents/server/application/CreateDocument.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

Primero, en `src/documents/server/application/test/factories.ts`, la fábrica `createDocument` copia una lista fija de campos y descartaría `layout`: agrega `layout: metadata.layout,` después de `position: metadata.position,` en el objeto que pasa a `Document.create`.

Luego agregar a `CreateDocument.test.ts` (importar `InvalidDocumentLayoutError` de `../domain/errors`, `type LayoutDeclaration` de `../domain/layout/DocumentLayout` y `type LayoutValidator` de `../domain/ports/LayoutValidator`):

```ts
  describe("layout", () => {
    const defaultLayout: LayoutDeclaration = { "left-side": ["navigation"] };
    const create = (input: object, parentLayout?: LayoutDeclaration, validate: LayoutValidator = () => []) => {
      const parent = createDocument("index", {
        title: "Root",
        description: "d",
        id: "root",
        ...(parentLayout ? { layout: parentLayout } : {}),
      });
      const repository = createRepository({
        getByPath: vi.fn(async (_nanobookId: string, path: string) => Result.ok(path === "index" ? parent : null)),
      });
      return new CreateDocument(repository, createEventBus(), allowAllAuthorizer(), { validate, defaultLayout })
        .execute("book-a", buildDocumentInput({ id: "child", path: "intro", ...input }), "author-1");
    };

    it("uses the layout the input brings", async () => {
      const result = await create({ layout: { "right-side": "toc" } }, { footer: [] });

      expect(result.getValue().getMetadata().layout).toEqual({ "right-side": ["toc"] });
    });

    it("copies the parent's layout when the input brings none, even an empty one", async () => {
      expect((await create({}, { "right-side": ["toc"] })).getValue().getMetadata().layout).toEqual({ "right-side": ["toc"] });
      expect((await create({}, {})).getValue().getMetadata().layout).toEqual({});
    });

    it("falls back to the default when the parent declares none", async () => {
      expect((await create({})).getValue().getMetadata().layout).toEqual(defaultLayout);
    });

    it("gives the root index the default layout", async () => {
      const repository = createRepository();

      const result = await new CreateDocument(repository, createEventBus(), allowAllAuthorizer(), { validate: () => [], defaultLayout })
        .execute("book-a", buildDocumentInput({ id: "root", path: "index" }), "author-1");

      expect(result.getValue().getMetadata().layout).toEqual(defaultLayout);
    });

    it("rejects an invalid layout in the input without creating", async () => {
      const result = await create({ layout: { "left-side": "ghost" } }, undefined, () => [
        { region: "left-side", name: "ghost", message: "no existe" },
      ]);

      expect(result.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
    });
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/application/CreateDocument.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`CreateDocument.ts`:

1. Importar `import type { LayoutValidator } from "../domain/ports/LayoutValidator";`, `import type { LayoutDeclaration } from "../domain/layout/DocumentLayout";` y `import { checkLayout } from "./layout/checkLayout";`.
2. Constructor:

```ts
  constructor(
    private repository: ContentRepository,
    private eventBus: EventBus,
    private authorizer: Authorizer,
    /** Validación contra el registro de piezas y layout para documentos sin padre que lo declare. */
    private layouts: { validate: LayoutValidator; defaultLayout: LayoutDeclaration } = {
      validate: () => [],
      defaultLayout: {},
    },
  ) {}
```

3. Después de `if (!parent.isSuccess) return Result.fail(parent.getError());`:

```ts
    // El layout es explícito en cada documento: el que trae la entrada, o una copia del padre o del valor
    // por defecto, que desde entonces es del documento.
    const layout = input.layout !== undefined
      ? checkLayout(input.layout, this.layouts.validate)
      : Result.ok(structuredClone(parent.getValue()?.getMetadata().layout ?? this.layouts.defaultLayout));
    if (!layout.isSuccess) return Result.fail(layout.getError());
```

4. En el objeto de `Document.create`, agregar `layout: layout.getValue(),` después de `cover: input.cover,`.

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents/server src/nanobooks/server`
Expected: PASS (`DocumentModuleRootDocument` sigue creando la raíz con `CreateDocument`).

- [ ] **Step 5: Commit**

```bash
git add src/documents/server/application
git commit -m "feat(documents): un documento nuevo copia el layout de su índice o el por defecto

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: El layout viaja por la API, los agentes y el editor

**Files:**
- Modify: `src/documents/server/application/dto/CreateDocumentRequest.ts`, `UpdateDocumentRequest.ts`
- Modify: `src/documents/server/infraestructure/rest/mappers/toDocumentInput.ts`
- Create: `src/documents/server/infraestructure/rest/mappers/toDocumentInput.test.ts`
- Modify: `src/documents/server/infraestructure/agents/registerDocumentAgentTools.ts:58-69`
- Test: `src/documents/server/infraestructure/agents/registerDocumentAgentTools.test.ts`
- Modify: `src/documents/browser/infraestructure/documentWriter/HttpDocumentWriter.ts:26-42`

- [ ] **Step 1: Escribir las pruebas que fallan**

`toDocumentInput.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { toDocumentInput } from "./toDocumentInput";

const request = { path: "intro", title: "T", description: "d", content: "# T" };

describe("toDocumentInput", () => {
  it("forwards the layout when the request brings one", () => {
    expect(toDocumentInput("doc-1", { ...request, layout: { "left-side": "navigation" } }).layout).toEqual({
      "left-side": "navigation",
    });
  });

  it("leaves it out when the request does not bring one, so an update keeps the stored one", () => {
    expect("layout" in toDocumentInput("doc-1", request)).toBe(false);
  });
});
```

En `registerDocumentAgentTools.test.ts`, con el `fakeRegistry()` que ya tiene el archivo (registra las herramientas con el mismo armado que usan sus otras pruebas):

```ts
  it("accepts a layout when creating and updating", () => {
    const { tools, registry } = fakeRegistry();
    // registra las herramientas en `registry` igual que las demás pruebas del archivo
    const base = { nanobookId: "b", path: "p", title: "t", description: "", content: "", layout: { "left-side": ["navigation"] } };

    expect(tools.get("create_document")!.input.safeParse(base).success).toBe(true);
    expect(tools.get("update_document")!.input.safeParse({ ...base, id: "doc-1" }).success).toBe(true);
    expect(tools.get("create_document")!.input.safeParse({ ...base, layout: "navigation" }).success).toBe(false);
  });
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/documents/server/infraestructure`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Ambos requests: agregar al final

```ts
  /** Declaración `layout` (región → piezas). Ausente al actualizar: se conserva la guardada. */
  layout?: unknown;
```

`toDocumentInput.ts`: agregar al final del objeto devuelto

```ts
    ...(request.layout !== undefined ? { layout: request.layout } : {}),
```

`registerDocumentAgentTools.ts`, en `documentInput`:

```ts
    layout: z
      .record(z.string(), z.unknown())
      .optional()
      .describe("Qué pieza ocupa cada región del layout (guía layout). Omitirlo al actualizar conserva el actual; {} lo vacía."),
```

`HttpDocumentWriter.ts`, en `toUpdateDocumentRequest`, agregar `layout: document.metadata.layout,` después de `position`.

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run src/documents`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/documents
git commit -m "feat(documents): el layout viaja por la API, las herramientas de agente y el editor

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Composición: registro, validador y layout por defecto

**Files:**
- Create: `src/application/server/defaultDocumentLayout.ts`, `defaultDocumentLayout.test.ts`
- Create: `src/layouts/pieces/layoutPiecesGuide.ts`, `layoutPiecesGuide.test.ts`
- Modify: `src/documents/server/index.ts` (`DocumentModule.create`, exportar tipos)
- Modify: `src/nanobooks/server/index.ts` (`NanobookModule.create`)
- Modify: `src/application/server/Application.ts`
- Test: `src/documents/server/index.test.ts`, `src/nanobooks/server/index.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

`src/application/server/defaultDocumentLayout.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "../../layouts/pieces";
import { DEFAULT_DOCUMENT_LAYOUT, defaultDocumentLayout } from "./defaultDocumentLayout";

describe("defaultDocumentLayout", () => {
  it("is breadcrumb, navigation and table of contents", () => {
    expect(DEFAULT_DOCUMENT_LAYOUT).toEqual({
      "header-bottom": ["breadcrumb"],
      "left-side": ["navigation"],
      "right-side": ["toc"],
    });
  });

  it("keeps only the pieces of the composed modules", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([
      { name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", regions: ["right-side"], props: z.object({}) },
    ]);

    expect(defaultDocumentLayout(registry)).toEqual({ "right-side": ["toc"] });
  });
});
```

`src/layouts/pieces/layoutPiecesGuide.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { layoutPiecesGuide } from "./layoutPiecesGuide";

describe("layoutPiecesGuide", () => {
  it("lists each registered piece with its regions and props", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([
      { name: "toc", component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro", regions: ["left-side", "right-side"], props: z.object({}).strict(), label: "En esta página" },
    ]);

    const guide = layoutPiecesGuide(registry);

    expect(guide.topic).toBe("layout");
    expect(guide.content).toContain("`toc`");
    expect(guide.content).toContain("left-side, right-side");
    expect(guide.content).toContain("sin props");
  });
});
```

En `src/documents/server/index.test.ts` y `src/nanobooks/server/index.test.ts`, pasar el nuevo argumento en cada llamada a `create`: `{ validate: () => [], defaultLayout: {} }`.

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/application/server/defaultDocumentLayout.test.ts src/layouts/pieces/layoutPiecesGuide.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`src/application/server/defaultDocumentLayout.ts`:

```ts
import type { LayoutDeclaration } from "../../documents/server/domain/layout/DocumentLayout";
import type { LayoutPieceRegistry } from "../../layouts/pieces";

/**
 * Lo que se ve hoy en un documento: migas, navegación y tabla de contenidos. Nombra piezas de varios
 * módulos, por eso vive en la composición. Lo usan la creación de documentos y la migración.
 * Solo imports de tipo: el script de migración lo carga fuera de Astro.
 */
export const DEFAULT_DOCUMENT_LAYOUT: LayoutDeclaration = {
  "header-bottom": ["breadcrumb"],
  "left-side": ["navigation"],
  "right-side": ["toc"],
};

/** El layout por defecto sin las piezas de los módulos que no se compusieron. */
export function defaultDocumentLayout(registry: LayoutPieceRegistry): LayoutDeclaration {
  const layout: LayoutDeclaration = {};
  for (const [region, entries] of Object.entries(DEFAULT_DOCUMENT_LAYOUT)) {
    const available = entries.filter((entry) => typeof entry === "string" && registry.find(entry));
    if (available.length > 0) layout[region] = available;
  }
  return layout;
}
```

`src/layouts/pieces/layoutPiecesGuide.ts`:

```ts
import { z } from "zod";
import type { AgentGuideDefinition } from "../../shared/server/agents/AgentGuideDefinition";
import type { LayoutPieceRegistry } from "./LayoutPieceRegistry";
import { LAYOUT_REGIONS, LAYOUT_REGION_CARDINALITY } from "./regions";

function describeProps(schema: z.ZodType<unknown>): string {
  const json = z.toJSONSchema(schema) as { properties?: Record<string, unknown> };
  const properties = Object.keys(json.properties ?? {});
  return properties.length === 0 ? "sin props" : `props: \`${JSON.stringify(json.properties)}\``;
}

/** Guía `layout` para los agentes, generada desde las piezas registradas al componer. */
export function layoutPiecesGuide(registry: LayoutPieceRegistry): AgentGuideDefinition {
  const regions = LAYOUT_REGIONS.map(
    (region) => `- \`${region}\`: ${LAYOUT_REGION_CARDINALITY[region] === "one" ? "una pieza" : "varias piezas"}`,
  ).join("\n");
  const pieces = registry.pieces
    .map((piece) => `- \`${piece.name}\`${piece.label ? ` (${piece.label})` : ""}: ${piece.regions.join(", ")} · ${describeProps(piece.props)}`)
    .join("\n");
  return {
    topic: "layout",
    summary: "Qué piezas puede ubicar un documento en las regiones de su página (clave `layout` del frontmatter).",
    content: `# Layout de un documento

La clave \`layout\` de un documento dice qué pieza ocupa cada región de su página. Una región que no aparece queda vacía.

\`\`\`yaml
layout:
  header-bottom: [breadcrumb]
  left-side: [navigation]
  right-side: [toc]
\`\`\`

Una pieza se escribe por su nombre o, si tiene props, como \`{ nombre: { …props } }\`.

## Regiones
${regions}

## Piezas
${pieces || "- (ninguna registrada)"}

Al crear un documento sin \`layout\` se copia el de su índice. Al actualizarlo, omitir \`layout\` conserva el actual; \`layout: {}\` lo vacía.
`,
  };
}
```

Exportarla desde `src/layouts/pieces/index.ts`: `export { layoutPiecesGuide } from "./layoutPiecesGuide";`.

`src/documents/server/index.ts`:
- Exportar tipos: `export type { LayoutDeclaration, LayoutPlacement } from "./domain/layout/DocumentLayout";`, `export type { LayoutValidator } from "./domain/ports/LayoutValidator";`, `export type { DocumentLayoutIssue } from "./domain/errors";`.
- `create` gana un quinto parámetro y lo pasa a los casos de uso:

```ts
  static async create(
    eventBus: EventBus,
    authorization: Authorization,
    agentTools: RegisterTools,
    agentGuides: RegisterGuides,
    /** Cómo valida el layout el registro de piezas y qué layout recibe un documento sin padre que lo declare. */
    layouts: { validate: LayoutValidator; defaultLayout: LayoutDeclaration },
  ) {
    // …
    const createDocument = new CreateDocument(contentRepository, eventBus, authorization, layouts);
    const updateDocument = new UpdateDocument(contentRepository, eventBus, authorization, layouts.validate);
```

`src/nanobooks/server/index.ts`: `create` gana el mismo quinto parámetro `documentLayouts: { validate: LayoutValidator; defaultLayout: LayoutDeclaration }` (tipos importados de `../../documents/server`) y lo reenvía: `DocumentModule.create(eventBus, authorization, agentTools, agentGuides, documentLayouts)`.

`src/application/server/Application.ts`:
1. Imports: `import { createLayoutPieceRegistry, layoutPiecesGuide, validateLayout, type LayoutPieceRegistry } from "../../layouts/pieces";`, `import { navigationLayoutPieces } from "../../navigation/server";`, `import { documentsLayoutPieces, type LayoutValidator } from "../../documents/server";`, `import { defaultDocumentLayout } from "./defaultDocumentLayout";`.
2. Antes de `NanobookModule.create`:

```ts
    // Piezas que los documentos pueden ubicar en las regiones del layout; cada módulo compuesto ofrece las suyas.
    const layoutPieces = createLayoutPieceRegistry();
    layoutPieces.register(navigationLayoutPieces);
    layoutPieces.register(documentsLayoutPieces);
    agentModule.registerGuides.register(layoutPiecesGuide(layoutPieces));
    const validateDocumentLayout: LayoutValidator = (placements) =>
      validateLayout(layoutPieces, placements).issues.map(({ region, name, message }) => ({ region, name, message }));
```

3. Pasar `{ validate: validateDocumentLayout, defaultLayout: defaultDocumentLayout(layoutPieces) }` como quinto argumento de `NanobookModule.create`.
4. Agregar `public readonly layoutPieces: LayoutPieceRegistry,` al final del constructor y `layoutPieces` al final de `new Application(...)`. Deja `layoutRegions` tal cual: la Task 12 lo retira.

Comprueba la forma de `agentModule.registerGuides` (en `src/agents/server`): si es una función y no un objeto con `register`, llámala como lo hacen los demás módulos.

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src
git commit -m "feat(application): compone el registro de piezas, la validación y el layout por defecto

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Migración de los documentos existentes

**Files:**
- Create: `scripts/migrate-document-layout.ts`, `scripts/migrate-document-layout.test.ts`
- Modify: `package.json` (scripts)

- [ ] **Step 1: Escribir las pruebas que fallan**

`scripts/migrate-document-layout.test.ts`. Como `scripts/migrate-index-list-block.test.ts`, crea a mano una tabla `document` mínima en una base libSQL en memoria (no usa las migraciones de Drizzle), con las columnas que lee y escribe el script:

```ts
import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_DOCUMENT_LAYOUT } from "../src/application/server/defaultDocumentLayout";
import { migrateDocumentLayout, withLayoutBlock } from "./migrate-document-layout";

const clients: Array<ReturnType<typeof createClient>> = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

async function createDatabase() {
  const client = createClient({ url: ":memory:" });
  clients.push(client);
  await client.execute(`CREATE TABLE document (
    id TEXT PRIMARY KEY,
    nanobook_id TEXT NOT NULL,
    path TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    raw_frontmatter TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`);
  const rows: Array<[string, string, string, number | null]> = [
    ["intro", "intro", "{}", null],
    ["guide", "guide", '{"layout":{"footer":[]}}', null],
    ["gone", "gone", "{}", 1],
  ];
  for (const [id, path, metadata, deletedAt] of rows) {
    await client.execute({
      sql: "INSERT INTO document (id, nanobook_id, path, metadata_json, raw_frontmatter, updated_at, deleted_at) VALUES (?, 'nb-1', ?, ?, ?, 0, ?)",
      args: [id, path, metadata, '---\ntitle: "T"\nposition: 0\n---\n', deletedAt],
    });
  }
  return client;
}

describe("withLayoutBlock", () => {
  it("adds the layout block before the closing fence of the frontmatter", () => {
    const raw = '---\ntitle: "T"\nposition: 0\n---\n';

    expect(withLayoutBlock(raw, { "left-side": ["navigation"] })).toBe(
      '---\ntitle: "T"\nposition: 0\nlayout:\n  left-side:\n    - navigation\n---\n',
    );
    expect(withLayoutBlock("", { "left-side": ["navigation"] })).toBe("");
  });
});

describe("migrateDocumentLayout", () => {
  it("simulates by default and writes nothing", async () => {
    const client = await createDatabase();

    const entries = await migrateDocumentLayout(client, { apply: false });

    expect(entries.map((entry) => [entry.path, entry.kind, entry.migrated])).toEqual([
      ["guide", "already", false],
      ["intro", "missing", false],
    ]);
  });

  it("writes the default layout to documents without one, once", async () => {
    const client = await createDatabase();

    await migrateDocumentLayout(client, { apply: true });
    const second = await migrateDocumentLayout(client, { apply: true });

    const row = (await client.execute("SELECT metadata_json, raw_frontmatter, revision FROM document WHERE path = 'intro'")).rows[0];
    expect(JSON.parse(String(row.metadata_json)).layout).toEqual(DEFAULT_DOCUMENT_LAYOUT);
    expect(String(row.raw_frontmatter)).toContain("layout:");
    expect(Number(row.revision)).toBe(2);
    expect(second.every((entry) => !entry.migrated)).toBe(true);
  });
});
```

(La salida exacta de `withLayoutBlock` depende del estilo de `yaml`; usa el mismo que fijaste en la Task 1.)

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run scripts/migrate-document-layout.test.ts`
Expected: FAIL, no existe el módulo.

- [ ] **Step 3: Implementar**

`scripts/migrate-document-layout.ts`, con la misma estructura que `migrate-index-list-block.ts` (simulación por defecto, `--apply`, `--database-url`, `describeDatabaseTarget`, escritura condicionada a la revisión leída, sin eventos):

```ts
import { createClient, type Client } from "@libsql/client";
import { stringify } from "yaml";

import { DEFAULT_DOCUMENT_LAYOUT } from "../src/application/server/defaultDocumentLayout";
import type { LayoutDeclaration } from "../src/documents/server/domain/layout/DocumentLayout";
import { describeDatabaseTarget } from "./describeDatabaseTarget";

/**
 * Escribe en los documentos sin `layout` el que se ve hoy (migas, navegación y TOC): desde este cambio,
 * una región que el documento no declara queda vacía. No emite eventos (el bus es de cada proceso): las
 * cachés las renuevan el despliegue (memoria) y el namespace `document:v3` (Vercel).
 *
 * - `already`: ya declara `layout`; no se toca.
 * - `missing`: no lo declara; recibe el layout por defecto.
 */
export type LayoutMigrationKind = "already" | "missing";

export interface LayoutMigrationEntry {
  id: string;
  nanobookId: string;
  path: string;
  kind: LayoutMigrationKind;
  migrated: boolean;
}

export interface LayoutMigrationOptions {
  apply: boolean;
  now?: () => Date;
}

const FRONTMATTER = /^(---\r?\n[\s\S]*?\r?\n)(---\r?\n?)/;

/** El frontmatter guardado con el bloque `layout` antes de su cierre; sin frontmatter, igual. */
export function withLayoutBlock(rawFrontmatter: string, layout: LayoutDeclaration): string {
  return rawFrontmatter.replace(FRONTMATTER, (_match, head: string, close: string) => `${head}${stringify({ layout })}${close}`);
}

export async function migrateDocumentLayout(
  client: Client,
  options: LayoutMigrationOptions,
): Promise<LayoutMigrationEntry[]> {
  const now = options.now ?? (() => new Date());
  const result = await client.execute(
    `SELECT id, nanobook_id, path, metadata_json, raw_frontmatter, revision
     FROM document
     WHERE deleted_at IS NULL
     ORDER BY nanobook_id, path`,
  );

  const entries: LayoutMigrationEntry[] = [];
  for (const row of result.rows) {
    const metadata = JSON.parse(String(row.metadata_json)) as Record<string, unknown>;
    const entry: LayoutMigrationEntry = {
      id: String(row.id),
      nanobookId: String(row.nanobook_id),
      path: String(row.path),
      kind: metadata.layout === undefined ? "missing" : "already",
      migrated: false,
    };

    if (entry.kind === "missing" && options.apply) {
      const revision = Number(row.revision);
      const updated = await client.execute({
        sql: `UPDATE document
              SET metadata_json = ?, raw_frontmatter = ?, revision = ?, updated_at = ?
              WHERE id = ? AND nanobook_id = ? AND revision = ? AND deleted_at IS NULL`,
        args: [
          JSON.stringify({ ...metadata, layout: DEFAULT_DOCUMENT_LAYOUT }),
          withLayoutBlock(String(row.raw_frontmatter), DEFAULT_DOCUMENT_LAYOUT),
          revision + 1,
          now().getTime(),
          entry.id,
          entry.nanobookId,
          revision,
        ],
      });
      if (updated.rowsAffected !== 1) {
        throw new Error(`"${entry.path}" (${entry.id}) cambió durante la migración; vuelve a ejecutarla`);
      }
      entry.migrated = true;
    }
    entries.push(entry);
  }
  return entries;
}

function report(entries: LayoutMigrationEntry[], options: LayoutMigrationOptions): void {
  const missing = entries.filter((entry) => entry.kind === "missing").length;
  console.log(`Documentos: ${entries.length} · con layout: ${entries.length - missing} · sin layout: ${missing}`);
  const migrated = entries.filter((entry) => entry.migrated).length;
  console.log(options.apply ? `\nMigrados: ${migrated}.` : `\nSimulación: no se escribió nada. Usa --apply para migrar.`);
}

async function main(): Promise<void> {
  const options: LayoutMigrationOptions = { apply: process.argv.includes("--apply") };
  const url = argument("--database-url") ?? process.env.DATABASE_URL?.trim() ?? "file:./data/nanobook.db";
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  console.log(`Base de datos: ${describeDatabaseTarget(url)}${options.apply ? "" : " (simulación)"}`);
  try {
    report(await migrateDocumentLayout(client, options), options);
  } finally {
    client.close();
  }
}

function argument(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1]?.endsWith("migrate-document-layout.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
```

`package.json`, junto a los scripts de `migrate-index-list`:

```json
    "documents:migrate-layout": "tsx --env-file-if-exists=.env scripts/migrate-document-layout.ts",
    "documents:migrate-layout:staging": "tsx --env-file=.env.staging scripts/migrate-document-layout.ts",
```

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npx vitest run scripts/migrate-document-layout.test.ts`
Expected: PASS.

Run: `npm run documents:migrate-layout` (simulación contra la base local)
Expected: imprime el recuento y «Simulación: no se escribió nada». Si `tsx` falla al cargar un import de Astro, revisa que `defaultDocumentLayout.ts` y `DocumentLayout.ts` solo tengan imports de tipo o de librerías.

- [ ] **Step 5: Aplicar en la base local**

Run: `npm run documents:migrate-layout -- --apply`
Expected: «Migrados: N». Lo necesita la verificación en el navegador de la Task 12.

- [ ] **Step 6: Commit**

```bash
git add scripts/migrate-document-layout.ts scripts/migrate-document-layout.test.ts package.json
git commit -m "feat(documents): migración que escribe el layout actual en los documentos existentes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: El layout dibuja las regiones que declara el documento

**Files:**
- Modify: `src/layouts/Layout.astro`, `src/layouts/components/{LayoutShell,Header,Footer,Background,SidePanel,SidePanelToggle,LayoutRegion}.astro`
- Modify: `src/documents/browser/ui/pages/{DocumentPage,EditPage,NewPage,PreviewPage}.astro`
- Modify: `src/application/server/Application.ts` (retirar `layoutRegions`)

Sin prueba automática: el marcado del layout se verifica en el navegador (decisión ya tomada al quitar las pruebas que repetían el marcado).

- [ ] **Step 1: `Layout.astro` valida una vez y arma las regiones de la página**

Props: reemplazar `context?: unknown;` por

```ts
  /** Lo que la página sabe de la ruta, para las piezas de las regiones; el layout no lo lee. */
  context?: unknown;
  /** Qué pieza ocupa cada región, como lo declara el documento. Sin `layout`, ninguna región. */
  layout?: readonly LayoutPlacementInput[];
```

En el frontmatter (importar `createPageRegions`, `validateLayout` y `type LayoutPlacementInput` de `./pieces`): agrega `layout = [],` a la desestructuración existente de `Astro.props` y, **después** de `const app = await getApp();` (no antes: `app` no existe todavía), agrega:

```ts
const placed = validateLayout(app.layoutPieces, layout);
for (const issue of placed.issues) {
  console.warn(`Layout de "${title}": se omite ${issue.name || "una pieza"} en ${issue.region}. ${issue.message}`);
}
const regions = createPageRegions(placed.pieces, context);
```

Y pasar `regions={regions}` a `<LayoutShell>` en lugar de `context={context}`.

- [ ] **Step 2: `LayoutShell` y los componentes de región reciben `regions`**

En `LayoutShell.astro`, `Header.astro`, `Footer.astro`, `Background.astro` y `SidePanel.astro`: el prop `context?: unknown` pasa a ser `regions: PageRegions` (`import type { PageRegions } from "../pieces";`) y se reenvía igual que antes se reenviaba `context` (`<Background regions={regions} />`, `<SidePanel side="left" regions={regions} />`, `<LayoutRegion name="footer" regions={regions} />`, etc.). En `Header.astro`, también `<SidePanelToggle side="left" regions={regions} />` y `<SidePanelToggle side="right" regions={regions} />`.

`LayoutRegion.astro` queda:

```astro
---
import type { LayoutRegionName, PageRegions } from "../pieces";
import { loadLayoutPiece } from "../pieces/loadLayoutPiece";

interface Props {
  name: LayoutRegionName;
  regions: PageRegions;
}

// Dibuja las piezas que el documento ubicó en esta región, ya validadas, con sus props y el contexto
// de la página; sin piezas, nada.
const { name, regions } = Astro.props;
const pieces = await Promise.all(
  regions.piecesFor(name).map(async (piece) => ({ Piece: await loadLayoutPiece(piece.component), props: piece.props })),
);
---

{pieces.map(({ Piece, props }) => <Piece {...props} context={regions.context} />)}
```

`SidePanel.astro`: quitar el import de `getApp` y calcular `const label = regions.labelFor(region) ?? "panel lateral";`. `SidePanelToggle.astro`: agregar `regions: PageRegions` a sus props, quitar `getApp` y `const label = regions.labelFor(region) ?? "Panel lateral";`.

- [ ] **Step 3: Las páginas de documents pasan su layout**

En `DocumentPage.astro`, `EditPage.astro`, `NewPage.astro` y `PreviewPage.astro`, agregar al `<Layout …>`:

```astro
  layout={document.getLayout().placements()}
```

(En `DocumentPage` la prop es `Astro.props.document`; desestrúctrala junto a `nanobook` y `user` si hace falta. `NewPage` recibe el índice padre: usa su layout, como se acordó.)

- [ ] **Step 4: Retirar el registro por región de la composición**

En `Application.ts`: borrar los imports de `createLayoutRegions`, `LayoutRegions`, `NavigationLayoutModule` (deja `NavigationBlocksModule`) y `DocumentsLayoutModule`, las líneas que crean `layoutRegions` y registran los módulos de layout, el campo `layoutRegions` del constructor y su argumento en `new Application(...)`.

- [ ] **Step 5: Comprobar tipos y pruebas**

Run: `npx astro check`
Expected: 0 errores (corrige cualquier uso restante de `app.layoutRegions` o de `context` en los componentes de región).

Run: `npm test`
Expected: PASS. Si `themeStyles.test.ts` o `profile.test.ts` buscan un texto que cambió en `LayoutShell`/`Header`, ajusta solo la expectativa afectada.

- [ ] **Step 6: Verificar en el navegador**

Run: `npm run dev` y abre un documento migrado (`/n/<slug>/<path>`). Comprueba:
1. Migas en la franja bajo la cabecera, navegación a la izquierda y TOC a la derecha, como antes.
2. Bajo 768px de ancho: el disparador izquierdo (ícono) y el derecho («En esta página») abren y cierran sus paneles; Escape cierra.
3. Edita el documento y cambia su frontmatter a `layout: { right-side: [navigation] }`: tras guardar, la navegación aparece a la derecha y no hay migas ni TOC; el disparador derecho dice «Navegación».
4. Escribe `layout: { left-side: [ghost] }` y guarda: el editor muestra el error de layout y no guarda.
5. En una página fuera de documents (p. ej. `/themes`), no aparecen regiones.

- [ ] **Step 7: Commit**

```bash
git add src
git commit -m "feat(layouts): las regiones se dibujan con el layout que declara el documento

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Retirar el registro por región, guías y documentación

**Files:**
- Delete: `src/layouts/regions/` (todo), `src/navigation/browser/layoutPieces.ts`, `src/navigation/browser/layoutPieces.test.ts`, `src/documents/browser/layoutPieces.ts`, `src/documents/browser/layoutPieces.test.ts`
- Modify: `src/navigation/browser/index.ts` (quitar `NavigationLayoutModule` y la reexportación de `navigationLayoutPieces`)
- Modify: `src/documents/server/infraestructure/agents/registerDocumentAgentGuides.ts`
- Modify: `src/layouts/README.md`, `src/documents/README.md`, `src/navigation/README.md`, `src/nanobooks/README.md`

- [ ] **Step 1: Borrar el código anterior**

```bash
git rm -r src/layouts/regions src/navigation/browser/layoutPieces.ts src/navigation/browser/layoutPieces.test.ts src/documents/browser/layoutPieces.ts src/documents/browser/layoutPieces.test.ts
```

En `src/navigation/browser/index.ts`, quitar el import de `LayoutRegions`, el de `navigationLayoutPieces`, su reexportación y la clase `NavigationLayoutModule`.

Run: `npx astro check && npm test`
Expected: 0 errores y PASS. Busca restos con `rg "layouts/regions|LayoutRegions|NavigationLayoutModule|DocumentsLayoutModule|layoutRegions" src scripts` → sin resultados fuera de los README.

- [ ] **Step 2: Guía de documentos para agentes**

En `registerDocumentAgentGuides.ts`, agregar al final de `DOCUMENTS_GUIDE`:

```md
## Regiones de la página (`layout`)

Cada documento declara en \`layout\` qué pieza ocupa cada región de su página (migas, navegación, tabla de contenidos…). Las piezas y regiones disponibles están en la guía \`layout\`. Al crear un documento sin \`layout\` se copia el de su índice. En \`update_document\`, omitir \`layout\` conserva el actual y \`layout: {}\` lo vacía.
```

Run: `npx vitest run src/documents/server/infraestructure/agents`
Expected: PASS.

- [ ] **Step 3: Actualizar los README**

- `src/layouts/README.md`: reemplazar la descripción de `components/LayoutRegion.astro y regions/` por la de `pieces/` (registro de piezas con nombre, `validateLayout`, `PageRegions`, `layoutPiecesGuide`, carga diferida); `Layout` recibe `layout` y `context`; el árbol de archivos; la prueba (`npx vitest run src/layouts`). Mantener «Contrato de las regiones», cambiando «recibe un solo prop, `context`» por «recibe sus props validados y `context`».
- `src/documents/README.md`: `DocumentLayout`, `LayoutValidator`, `InvalidDocumentLayoutError` (422), la copia al crear, la regla de actualizar sin `layout`, `documentsLayoutPieces`, el namespace `document:v3`, el script `documents:migrate-layout`; quitar `DocumentsLayoutModule`.
- `src/navigation/README.md`: las piezas `breadcrumb` y `navigation` se definen en `server/layoutPieces.ts` y el documento decide dónde van; quitar `NavigationLayoutModule` y `browser/layoutPieces.ts`.
- `src/nanobooks/README.md`: `NanobookModule.create` recibe y reenvía `documentLayouts`.

- [ ] **Step 4: Verificación final**

Run: `npx astro check && npm test`
Expected: 0 errores y PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src
git commit -m "refactor(layouts): retira el registro de piezas por región y documenta el layout declarado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Despliegue

1. Ejecutar `npm run documents:migrate-layout:staging -- --apply` (y luego en producción) **antes** de desplegar el código de la Task 12.
2. Desplegar. Las cachés en memoria se renuevan con el despliegue y el namespace `document:v3` descarta las fuentes cacheadas en Vercel.
