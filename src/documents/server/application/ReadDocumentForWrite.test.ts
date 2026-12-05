import { describe, expect, it, vi } from "vitest";
import { AccessCheckFailedError, createAuthorizer, type Policy } from "../../../authorization/server";
import type { Document } from "../domain/Document";
import { ReadDocumentForWrite } from "./ReadDocumentForWrite";

const stored = { id: "guia" } as unknown as Document;

/** Hace de política del dueño del nanobook: `owner` escribe, `stranger` no sabe que existe. */
const ownerPolicy: Policy = {
  appliesTo: ["document"],
  evaluate: async ({ subject }) => {
    const userId = await subject.userId();
    if (userId === "owner") return { effect: "allow" };
    return { effect: "deny", reason: userId === "stranger" ? "not-found" : "forbidden" };
  },
};

function setup(document: Document | null = stored, policies: Policy[] = [ownerPolicy]) {
  const execute = vi.fn().mockResolvedValue(document);
  const authorizer = createAuthorizer(policies);
  const authorize = vi.spyOn(authorizer, "authorize");
  return { read: new ReadDocumentForWrite({ execute }, authorizer), execute, authorize };
}

describe("ReadDocumentForWrite", () => {
  it("asks to write the document before reading it", async () => {
    const { read, authorize } = setup();

    expect(await read.execute({ nanobookId: "book", path: "guia", actorId: "owner" })).toEqual({
      kind: "writable",
      document: stored,
    });
    expect(authorize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ action: "write", resource: { type: "document", id: "guia", nanobookId: "book" } }),
    );
  });

  it("reports a missing document only to a writer", async () => {
    expect(await setup(null).read.execute({ nanobookId: "book", path: "nada", actorId: "owner" })).toEqual({
      kind: "not-found",
    });
  });

  it("denies without reading, keeping the reason", async () => {
    for (const [actorId, reason] of [["visitor", "forbidden"], ["stranger", "not-found"]] as const) {
      const { read, execute } = setup();

      expect(await read.execute({ nanobookId: "book", path: "guia", actorId })).toEqual({ kind: "denied", reason });
      expect(execute).not.toHaveBeenCalled();
    }
  });

  it("propagates a technical failure of the access check instead of granting", async () => {
    const failing: Policy = { appliesTo: ["document"], evaluate: async () => { throw new Error("boom"); } };
    const { read, execute } = setup(stored, [failing]);

    await expect(read.execute({ nanobookId: "book", path: "guia", actorId: "owner" })).rejects.toBeInstanceOf(
      AccessCheckFailedError,
    );
    expect(execute).not.toHaveBeenCalled();
  });
});
