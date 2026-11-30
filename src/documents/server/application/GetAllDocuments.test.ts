import { describe, expect, it, vi } from "vitest";
import { Result } from "../../../shared/domain/Result";
import type { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import { GetAllDocuments } from "./GetAllDocuments";
import type { ProxyParser } from "./ProxyParser";

describe("GetAllDocuments", () => {
  it("lists the nanobook documents with their proxies resolved", async () => {
    const stored = [{ id: "stored" }] as unknown as Document[];
    const resolved = [{ id: "resolved" }] as unknown as Document[];
    const parseProxies = vi.fn().mockResolvedValue(resolved);
    const repository = { list: vi.fn().mockResolvedValue(Result.ok(stored)) } as unknown as ContentRepository;

    const getAll = new GetAllDocuments(repository, { parseProxies } as unknown as ProxyParser);

    const result = await getAll.execute("book");
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(resolved[0]);
    expect(parseProxies).toHaveBeenCalledWith("book", stored);
  });

  it("pairs each stored document with its resolved version", async () => {
    const stored = [{ id: "a" }, { id: "b" }] as unknown as Document[];
    const resolved = [{ id: "a'" }, { id: "b'" }] as unknown as Document[];
    const repository = { list: vi.fn().mockResolvedValue(Result.ok(stored)) } as unknown as ContentRepository;
    const parseProxies = vi.fn().mockResolvedValue(resolved);

    const chains = await new GetAllDocuments(repository, { parseProxies } as unknown as ProxyParser).executeChain("book");

    expect(chains).toEqual([
      { raw: stored[0], resolved: resolved[0] },
      { raw: stored[1], resolved: resolved[1] },
    ]);
  });

  it("returns an empty list when the repository fails", async () => {
    const repository = { list: vi.fn().mockResolvedValue(Result.fail(new Error("db"))) } as unknown as ContentRepository;

    expect(await new GetAllDocuments(repository, {} as ProxyParser).execute("book")).toEqual([]);
  });
});
