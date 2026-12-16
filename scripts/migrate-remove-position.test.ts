import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";
import { migrateRemovePosition, withoutPosition } from "./migrate-remove-position";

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
  const rows: Array<[string, string, string, string, number | null]> = [
    ["intro", "intro", '{"title":"T","position":3}', '---\ntitle: "T"\nposition: 3\ntags: []\n---\n', null],
    ["clean", "clean", '{"title":"T"}', '---\ntitle: "T"\ntags: []\n---\n', null],
    ["gone", "gone", '{"position":1}', "---\nposition: 1\n---\n", 1],
  ];
  for (const [id, path, metadata, raw, deletedAt] of rows) {
    await client.execute({
      sql: "INSERT INTO document (id, nanobook_id, path, metadata_json, raw_frontmatter, updated_at, deleted_at) VALUES (?, 'nb-1', ?, ?, ?, 0, ?)",
      args: [id, path, metadata, raw, deletedAt],
    });
  }
  return client;
}

describe("withoutPosition", () => {
  it("removes only the top-level position line of the frontmatter", () => {
    expect(withoutPosition('---\ntitle: "T"\nposition: 0\ntags: []\n---\nposition: 9\n')).toBe(
      '---\ntitle: "T"\ntags: []\n---\nposition: 9\n',
    );
    expect(withoutPosition('---\r\nposition: 2\r\ntitle: "T"\r\n---\r\n')).toBe('---\r\ntitle: "T"\r\n---\r\n');
    expect(withoutPosition("")).toBe("");
  });

  it("leaves indented or nested keys alone", () => {
    const raw = "---\nlayout:\n  position: top\n---\n";

    expect(withoutPosition(raw)).toBe(raw);
  });
});

describe("migrateRemovePosition", () => {
  it("simulates by default and writes nothing", async () => {
    const client = await createDatabase();

    const entries = await migrateRemovePosition(client, { apply: false });

    expect(entries.map((entry) => [entry.path, entry.kind, entry.migrated])).toEqual([
      ["clean", "clean", false],
      ["intro", "pending", false],
    ]);
    const row = (await client.execute("SELECT metadata_json FROM document WHERE id = 'intro'")).rows[0];
    expect(String(row.metadata_json)).toContain("position");
  });

  it("cleans metadata and frontmatter, bumps the revision and skips deleted documents", async () => {
    const client = await createDatabase();

    const entries = await migrateRemovePosition(client, { apply: true, now: () => new Date(5000) });

    expect(entries.filter((entry) => entry.migrated).map((entry) => entry.path)).toEqual(["intro"]);
    const intro = (await client.execute("SELECT * FROM document WHERE id = 'intro'")).rows[0];
    expect(JSON.parse(String(intro.metadata_json))).toEqual({ title: "T" });
    expect(String(intro.raw_frontmatter)).toBe('---\ntitle: "T"\ntags: []\n---\n');
    expect([Number(intro.revision), Number(intro.updated_at)]).toEqual([2, 5000]);
    const clean = (await client.execute("SELECT revision FROM document WHERE id = 'clean'")).rows[0];
    expect(Number(clean.revision)).toBe(1);
    const gone = (await client.execute("SELECT metadata_json FROM document WHERE id = 'gone'")).rows[0];
    expect(String(gone.metadata_json)).toContain("position");
  });

  it("is idempotent", async () => {
    const client = await createDatabase();
    await migrateRemovePosition(client, { apply: true });

    const second = await migrateRemovePosition(client, { apply: true });

    expect(second.every((entry) => entry.kind === "clean" && !entry.migrated)).toBe(true);
  });
});
