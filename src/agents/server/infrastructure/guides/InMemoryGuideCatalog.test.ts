import { describe, expect, it } from "vitest";
import { InMemoryGuideCatalog } from "./InMemoryGuideCatalog";

const guide = (topic: string) => ({ topic, summary: `resumen ${topic}`, content: `# ${topic}` });

describe("InMemoryGuideCatalog", () => {
  it("finds a registered guide by topic", () => {
    const catalog = new InMemoryGuideCatalog();
    catalog.register(guide("documents"));

    expect(catalog.find("documents")).toEqual(guide("documents"));
    expect(catalog.find("other")).toBeUndefined();
  });

  it("lists topics and summaries in registration order", () => {
    const catalog = new InMemoryGuideCatalog();
    catalog.register(guide("b"));
    catalog.register(guide("a"));

    expect(catalog.list()).toEqual([
      { topic: "b", summary: "resumen b" },
      { topic: "a", summary: "resumen a" },
    ]);
  });

  it("rejects a duplicated topic", () => {
    const catalog = new InMemoryGuideCatalog();
    catalog.register(guide("documents"));

    expect(() => catalog.register(guide("documents"))).toThrow(
      "La guía de agente ya está registrada: documents",
    );
  });
});
