import remarkParse from "remark-parse";
import { unified } from "unified";
import { parse } from "yaml";
import type { ComponentBlockDefinition } from "./ComponentBlockDefinition";

/** Un problema concreto de un bloque dentro de un documento Markdown. */
export interface MarkdownBlockIssue {
  /** Nombre de la fence (`financial-chart`, `price-chart`, …). */
  readonly block: string;
  /** Línea (desde 1) donde empieza la fence. */
  readonly line: number;
  /** Ruta del campo afectado; vacía si afecta a todo el bloque. */
  readonly path: string;
  readonly message: string;
}

/** Forma mínima del árbol mdast que se necesita aquí; evita depender de `@types/mdast`. */
interface MarkdownNode {
  readonly type: string;
  readonly lang?: string | null;
  readonly value?: string;
  readonly position?: { readonly start: { readonly line: number } };
  readonly children?: readonly MarkdownNode[];
}

function codeFences(node: MarkdownNode, found: MarkdownNode[] = []): MarkdownNode[] {
  if (node.type === "code") found.push(node);
  for (const child of node.children ?? []) codeFences(child, found);
  return found;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Una fence se considera un intento de bloque si comparte con uno registrado el primer segmento
 * de su nombre (`financial-` en `financial-chartt`) o está a dos ediciones de él. Así se detectan
 * los errores de escritura sin tratar como bloque cualquier lenguaje de código.
 */
function looksLikeBlock(lang: string, known: readonly string[]): boolean {
  return known.some((name) => {
    const [first, ...rest] = name.split("-");
    if (rest.length > 0 && lang.startsWith(`${first}-`)) return true;
    return Math.min(lang.length, name.length) >= 5 && editDistance(lang, name) <= 2;
  });
}

/** Ruta legible de un campo, por ejemplo `series[0].values`; vacía si el error afecta a todo el bloque. */
function formatPath(path: readonly PropertyKey[]): string {
  return path
    .filter((part): part is string | number => typeof part !== "symbol")
    .map((part, index) => {
      if (typeof part === "number") return `[${part}]`;
      return index === 0 ? part : `.${part}`;
    })
    .join("");
}

function validateComponentBlock(definition: ComponentBlockDefinition, source: string, line: number): MarkdownBlockIssue[] {
  let payload: unknown;
  try {
    payload = parse(source);
  } catch {
    return [{ block: definition.name, line, path: "", message: "El contenido debe ser un documento YAML válido." }];
  }
  const parsed = definition.props.safeParse(payload);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => ({
    block: definition.name,
    line,
    path: formatPath(issue.path),
    message: issue.message,
  }));
}

/**
 * Comprueba los bloques de componentes de un documento Markdown con los mismos esquemas que usa
 * el renderizado, sin renderizar. Informa de todos los problemas de cada bloque. Una fence con un
 * nombre casi correcto (`financial-chartt`) se señala, porque de otro modo se publicaría en
 * silencio como código normal.
 */
export function validateMarkdownBlocks(
  markdown: string,
  definitions: readonly ComponentBlockDefinition[],
): readonly MarkdownBlockIssue[] {
  const tree = unified().use(remarkParse).parse(markdown) as unknown as MarkdownNode;
  const byName = new Map(definitions.map((definition) => [definition.name, definition]));
  const known = definitions.map(({ name }) => name);
  const issues: MarkdownBlockIssue[] = [];

  for (const fence of codeFences(tree)) {
    const lang = fence.lang;
    if (!lang) continue;
    const line = fence.position?.start.line ?? 0;

    const definition = byName.get(lang);
    if (definition) {
      issues.push(...validateComponentBlock(definition, fence.value ?? "", line));
      continue;
    }

    if (looksLikeBlock(lang, known)) {
      issues.push({
        block: lang,
        line,
        path: "",
        message: `«${lang}» no es un bloque conocido y se publicará como código. Bloques válidos: ${known.join(", ")}.`,
      });
    }
  }

  return issues;
}
