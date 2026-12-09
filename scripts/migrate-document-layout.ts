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
