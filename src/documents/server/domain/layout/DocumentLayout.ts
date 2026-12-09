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
      // Una región sin valor (`left-side:` en YAML) es una región vacía.
      for (const entry of Array.isArray(raw) ? raw : raw == null ? [] : [raw]) {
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
    // `fromEntries` define propiedades propias: una región llamada `__proto__` no toca el prototipo.
    return Object.fromEntries(
      [...this.regions].map(([region, refs]) => [
        region,
        refs.map(({ name, props }) => (Object.keys(props).length === 0 ? name : { [name]: structuredClone(props) })),
      ]),
    );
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
