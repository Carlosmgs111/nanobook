import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";

import { hashString } from "../src/documents/server/domain/hash";
import {
  INDEX_LIST_FENCE,
  classifyIndexBody,
  migrateIndexBody,
  migrateIndexListBlock,
} from "./migrate-index-list-block";

const clients: Array<ReturnType<typeof createClient>> = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

describe("classifyIndexBody", () => {
  it("tells apart indexes with the block, placeholders and hidden content", () => {
    expect(classifyIndexBody("Intro\n\n```index-list\n```\n")).toBe("already");
    expect(classifyIndexBody("")).toBe("placeholder");
    expect(classifyIndexBody("# Mi libro\n")).toBe("placeholder");
    expect(classifyIndexBody("# Mi libro\n\nUn párrafo que nunca se vio.")).toBe("hidden");
    expect(classifyIndexBody("Solo texto")).toBe("hidden");
  });

  it("replaces placeholders and only appends to hidden content when asked", () => {
    expect(migrateIndexBody("# Mi libro\n", false)).toBe(INDEX_LIST_FENCE);
    expect(migrateIndexBody("Texto oculto\n", false)).toBeNull();
    expect(migrateIndexBody("Texto oculto\n", true)).toBe(`Texto oculto\n\n${INDEX_LIST_FENCE}`);
    expect(migrateIndexBody(INDEX_LIST_FENCE, true)).toBeNull();
  });
});

describe("migrateIndexListBlock", () => {
  it("simulates by default: reports every index and writes nothing", async () => {
    const client = await createDatabase();

    const entries = await migrateIndexListBlock(client, { apply: false, includeHidden: false });

    expect(entries.map(({ path, kind, migrated }) => ({ path, kind, migrated }))).toEqual([
      { path: "guias/index", kind: "hidden", migrated: false },
      { path: "index", kind: "placeholder", migrated: false },
      { path: "ya/index", kind: "already", migrated: false },
    ]);
    expect(await bodyOf(client, "root-nb-1")).toBe("# Mi libro\n");
  });

  it("applies with the repository's write: new content hash and next revision", async () => {
    const client = await createDatabase();

    await migrateIndexListBlock(client, { apply: true, includeHidden: false, now: () => new Date(5) });

    const root = (await client.execute("SELECT * FROM document WHERE id = 'root-nb-1'")).rows[0];
    expect(root).toMatchObject({
      body: INDEX_LIST_FENCE,
      content_hash: await hashString(INDEX_LIST_FENCE),
      revision: 2,
      updated_at: 5,
    });
    // Sin --include-hidden, el contenido oculto queda como estaba; los documentos normales no se tocan.
    expect(await bodyOf(client, "guides")).toBe("Texto que nunca se mostró.\n");
    expect(await bodyOf(client, "doc")).toBe("# Documento\n");
  });

  it("appends the block to hidden content with --include-hidden", async () => {
    const client = await createDatabase();

    await migrateIndexListBlock(client, { apply: true, includeHidden: true });

    expect(await bodyOf(client, "guides")).toBe(`Texto que nunca se mostró.\n\n${INDEX_LIST_FENCE}`);
  });
});

async function bodyOf(client: ReturnType<typeof createClient>, id: string): Promise<string> {
  const result = await client.execute({ sql: "SELECT body FROM document WHERE id = ?", args: [id] });
  return String(result.rows[0]?.body);
}

async function createDatabase() {
  const client = createClient({ url: ":memory:" });
  clients.push(client);
  await client.execute(`CREATE TABLE document (
    id TEXT PRIMARY KEY,
    nanobook_id TEXT NOT NULL,
    path TEXT NOT NULL,
    body TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    content_hash TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`);
  const rows: Array<[string, string, string, number | null]> = [
    ["root-nb-1", "index", "# Mi libro\n", null],
    ["guides", "guias/index", "Texto que nunca se mostró.\n", null],
    ["done", "ya/index", `Intro\n\n${INDEX_LIST_FENCE}`, null],
    ["doc", "documento", "# Documento\n", null],
    ["gone", "borrado/index", "# Borrado\n", 1],
  ];
  for (const [id, path, body, deletedAt] of rows) {
    await client.execute({
      sql: "INSERT INTO document (id, nanobook_id, path, body, content_hash, updated_at, deleted_at) VALUES (?, 'nb-1', ?, ?, 'h', 0, ?)",
      args: [id, path, body, deletedAt],
    });
  }
  return client;
}
