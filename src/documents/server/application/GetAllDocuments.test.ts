import { describe, expect, it, vi } from "vitest";
import { Result } from "../../../shared/domain/Result";
import type { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import { GetAllDocuments } from "./GetAllDocuments";

describe("GetAllDocuments", () => {
  it("lists the nanobook documents", async () => {
    const stored = [{ id: "a" }, { id: "b" }] as unknown as Document[];
    const list = vi.fn().mockResolvedValue(Result.ok(stored));

    expect(await new GetAllDocuments({ list } as unknown as ContentRepository).execute("book")).toBe(stored);
    expect(list).toHaveBeenCalledWith("book");
  });

  it("returns an empty list when the repository fails", async () => {
    const repository = { list: vi.fn().mockResolvedValue(Result.fail(new Error("db"))) } as unknown as ContentRepository;

    expect(await new GetAllDocuments(repository).execute("book")).toEqual([]);
  });
});
