import { describe, expect, it } from "vitest";
import { Document } from "./Document";

describe("Document", () => {
  it("protects its serialized metadata from caller mutation", () => {
    const createdAt = new Date("2026-11-22T00:00:00.000Z");
    const document = Document.create(
      "guides/cache",
      {
        id: "guide-cache",
        title: "Cache guide",
        description: "How the cache works",
        createdAt,
        updatedAt: createdAt,
        position: 2,
        tags: ["cache"],
      },
      "# Cache",
    ).getValue();

    const metadata = document.getMetadata();
    metadata.title = "Mutated title";
    metadata.position = 99;
    metadata.tags?.push("mutated");

    const entry = document.parse();
    entry.metadata.title = "Serialized mutation";
    entry.metadata.position = 100;
    entry.metadata.tags?.push("serialized-mutation");

    expect(document.parse()).toMatchObject({
      title: "Cache guide",
      position: 2,
      metadata: { title: "Cache guide", position: 2, tags: ["cache"] },
    });
  });
});
