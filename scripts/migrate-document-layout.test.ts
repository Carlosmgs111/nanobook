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
