import { createClient, type Client } from "@libsql/client";

import { describeDatabaseTarget } from "./describeDatabaseTarget";

/**
 * Quita `position` de los documentos guardados: el atributo se eliminó (los hermanos se ordenan por
 * título), así que ni el JSON de metadatos ni el frontmatter crudo deben seguir cargándolo. No emite
 * eventos (el bus es de cada proceso): las cachés las renuevan el despliegue (memoria) y el namespace
 * `document:v3` (Vercel). El hash de contenido no cambia: se calcula sobre el cuerpo.
 *
 * - `clean`: no declara `position` ni en los metadatos ni en el frontmatter; no se toca.
 * - `pending`: lo declara en alguno de los dos; se limpian ambos.
 */
export type PositionMigrationKind = "clean" | "pending";

export interface PositionMigrationEntry {
  id: string;
  nanobookId: string;
  path: string;
  kind: PositionMigrationKind;
  migrated: boolean;
}

export interface PositionMigrationOptions {
  apply: boolean;
  now?: () => Date;
}

const FRONTMATTER = /^(---\r?\n)([\s\S]*?\r?\n)(---\r?\n?)/;
/** `position` como clave de primer nivel (sin sangría) con un valor escalar en una sola línea. */
const POSITION_LINE = /^position:[^\r\n]*(?:\r?\n|$)/m;

/** El frontmatter crudo sin la línea `position`; sin frontmatter o sin esa línea, igual. */
export function withoutPosition(rawFrontmatter: string): string {
  return rawFrontmatter.replace(FRONTMATTER, (_match, open: string, body: string, close: string) =>
    `${open}${body.replace(POSITION_LINE, "")}${close}`,
  );
}

export async function migrateRemovePosition(
  client: Client,
  options: PositionMigrationOptions,
): Promise<PositionMigrationEntry[]> {
  const now = options.now ?? (() => new Date());
  const result = await client.execute(
    `SELECT id, nanobook_id, path, metadata_json, raw_frontmatter, revision
     FROM document
     WHERE deleted_at IS NULL
     ORDER BY nanobook_id, path`,
  );

  const entries: PositionMigrationEntry[] = [];
  for (const row of result.rows) {
    const metadata = JSON.parse(String(row.metadata_json)) as Record<string, unknown>;
    const rawFrontmatter = String(row.raw_frontmatter);
    const cleanRaw = withoutPosition(rawFrontmatter);
    const hasPosition = Object.hasOwn(metadata, "position") || cleanRaw !== rawFrontmatter;
    const entry: PositionMigrationEntry = {
      id: String(row.id),
      nanobookId: String(row.nanobook_id),
      path: String(row.path),
      kind: hasPosition ? "pending" : "clean",
      migrated: false,
    };

    if (hasPosition && options.apply) {
      const { position: _removed, ...rest } = metadata;
      const revision = Number(row.revision);
      const updated = await client.execute({
        sql: `UPDATE document
              SET metadata_json = ?, raw_frontmatter = ?, revision = ?, updated_at = ?
              WHERE id = ? AND nanobook_id = ? AND revision = ? AND deleted_at IS NULL`,
        args: [JSON.stringify(rest), cleanRaw, revision + 1, now().getTime(), entry.id, entry.nanobookId, revision],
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

function report(entries: PositionMigrationEntry[], options: PositionMigrationOptions): void {
  const pending = entries.filter((entry) => entry.kind === "pending").length;
  console.log(`Documentos: ${entries.length} · sin position: ${entries.length - pending} · con position: ${pending}`);
  const migrated = entries.filter((entry) => entry.migrated).length;
  console.log(options.apply ? `\nMigrados: ${migrated}.` : `\nSimulación: no se escribió nada. Usa --apply para migrar.`);
}

async function main(): Promise<void> {
  const options: PositionMigrationOptions = { apply: process.argv.includes("--apply") };
  const url = argument("--database-url") ?? process.env.DATABASE_URL?.trim() ?? "file:./data/nanobook.db";
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  console.log(`Base de datos: ${describeDatabaseTarget(url)}${options.apply ? "" : " (simulación)"}`);
  try {
    report(await migrateRemovePosition(client, options), options);
  } finally {
    client.close();
  }
}

function argument(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1]?.endsWith("migrate-remove-position.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
