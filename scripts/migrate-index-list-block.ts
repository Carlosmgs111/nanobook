import { createClient, type Client } from "@libsql/client";

import { hashString } from "../src/documents/server/domain/hash";
import { describeDatabaseTarget } from "./describeDatabaseTarget";

/**
 * Migra los documentos índice al bloque `index-list`. Hasta ahora la página de un índice no mostraba su
 * cuerpo; con el bloque, el índice se pinta como cualquier documento y la lista aparece donde la declara.
 *
 * - `already`: ya declara el bloque; no se toca.
 * - `placeholder`: el cuerpo está vacío o solo repite un título (`# Nombre`, como nacen los índices); se
 *   reemplaza por el bloque.
 * - `hidden`: el cuerpo trae contenido que nunca se mostró. Por defecto no se toca y se informa; con
 *   `--include-hidden` se le añade el bloque al final y ese contenido pasa a verse.
 */
export const INDEX_LIST_FENCE = "```index-list\n```\n";

const FENCE_PATTERN = /^```index-list[ \t]*$/m;
const LONE_HEADING_PATTERN = /^#[ \t]+\S.*$/;

export type IndexBodyKind = "already" | "placeholder" | "hidden";

export function classifyIndexBody(body: string): IndexBodyKind {
  if (FENCE_PATTERN.test(body)) return "already";
  const trimmed = body.trim();
  if (trimmed === "" || (!trimmed.includes("\n") && LONE_HEADING_PATTERN.test(trimmed))) {
    return "placeholder";
  }
  return "hidden";
}

/** El cuerpo migrado, o `null` si no se toca. */
export function migrateIndexBody(body: string, includeHidden: boolean): string | null {
  switch (classifyIndexBody(body)) {
    case "already":
      return null;
    case "placeholder":
      return INDEX_LIST_FENCE;
    case "hidden":
      return includeHidden ? `${body.trimEnd()}\n\n${INDEX_LIST_FENCE}` : null;
  }
}

export interface IndexMigrationEntry {
  id: string;
  nanobookId: string;
  path: string;
  kind: IndexBodyKind;
  /** Primera línea con texto del cuerpo, para revisar los `hidden` sin abrir la base. */
  preview: string;
  migrated: boolean;
}

export interface IndexMigrationOptions {
  apply: boolean;
  includeHidden: boolean;
  now?: () => Date;
}

export async function migrateIndexListBlock(
  client: Client,
  options: IndexMigrationOptions,
): Promise<IndexMigrationEntry[]> {
  const now = options.now ?? (() => new Date());
  const result = await client.execute(
    `SELECT id, nanobook_id, path, body, revision
     FROM document
     WHERE deleted_at IS NULL AND (path = 'index' OR path LIKE '%/index')
     ORDER BY nanobook_id, path`,
  );

  const entries: IndexMigrationEntry[] = [];
  for (const row of result.rows) {
    const body = String(row.body);
    const next = migrateIndexBody(body, options.includeHidden);
    const entry: IndexMigrationEntry = {
      id: String(row.id),
      nanobookId: String(row.nanobook_id),
      path: String(row.path),
      kind: classifyIndexBody(body),
      preview: body.split("\n").find((line) => line.trim() !== "")?.trim().slice(0, 80) ?? "",
      migrated: false,
    };

    if (next !== null && options.apply) {
      // Misma escritura que el repositorio: nuevo hash del contenido y revisión +1, condicionada a la
      // revisión leída para no pisar una edición concurrente.
      const revision = Number(row.revision);
      const updated = await client.execute({
        sql: `UPDATE document
              SET body = ?, content_hash = ?, revision = ?, updated_at = ?
              WHERE id = ? AND nanobook_id = ? AND revision = ? AND deleted_at IS NULL`,
        args: [next, await hashString(next), revision + 1, now().getTime(), entry.id, entry.nanobookId, revision],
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

function report(entries: IndexMigrationEntry[], options: IndexMigrationOptions): void {
  const count = (kind: IndexBodyKind) => entries.filter((entry) => entry.kind === kind).length;
  console.log(
    `Índices: ${entries.length} · con el bloque: ${count("already")} · solo título o vacíos: ${count("placeholder")} · con contenido oculto: ${count("hidden")}`,
  );

  const hidden = entries.filter((entry) => entry.kind === "hidden");
  if (hidden.length > 0) {
    console.log("\nÍndices con contenido que hoy no se muestra:");
    for (const entry of hidden) {
      console.log(`  - ${entry.nanobookId} ${entry.path} (${entry.id}): ${entry.preview}`);
    }
    if (!options.includeHidden) {
      console.log("  No se tocan. Revísalos y usa --include-hidden para añadirles el bloque al final.");
    }
  }

  const migrated = entries.filter((entry) => entry.migrated).length;
  console.log(
    options.apply
      ? `\nMigrados: ${migrated}.`
      : `\nSimulación: no se escribió nada. Usa --apply para migrar.`,
  );
}

async function main(): Promise<void> {
  const options: IndexMigrationOptions = {
    apply: process.argv.includes("--apply"),
    includeHidden: process.argv.includes("--include-hidden"),
  };
  const url = argument("--database-url") ?? process.env.DATABASE_URL?.trim() ?? "file:./data/nanobook.db";
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  console.log(`Base de datos: ${describeDatabaseTarget(url)}${options.apply ? "" : " (simulación)"}`);

  try {
    report(await migrateIndexListBlock(client, options), options);
  } finally {
    client.close();
  }
}

function argument(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1]?.endsWith("migrate-index-list-block.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
