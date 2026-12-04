import { describe, expect, it, vi } from "vitest";

import type { ReadDocumentResult } from "../../application/ReadDocument";
import type { Document } from "../../domain/Document";
import { grantCookieName } from "./GrantCookie";
import { DocumentRouteGuard } from "./DocumentRouteGuard";

const document = { id: "doc" } as unknown as Document;

function resolve(result: ReadDocumentResult, cookie?: string, path: string | undefined = "guia") {
  const execute = vi.fn().mockResolvedValue(result);
  const response = { status: 200, headers: new Headers() };
  const request = new Request("https://nanobook.test/n/manual/guia", {
    headers: cookie ? { cookie } : {},
  });
  const pending = new DocumentRouteGuard({ execute }).resolve({
    nanobookId: "book-1",
    path,
    request,
    response,
    userId: async () => undefined,
  });
  return { pending, execute, response };
}

describe("DocumentRouteGuard", () => {
  it("answers 404 in plain text when there is no document to show", async () => {
    const { pending, response } = resolve({ kind: "not-found" });
    const result = (await pending) as Response;

    expect(result.status).toBe(404);
    expect(await result.text()).toBe("Document not found");
    expect(response.headers.get("Cache-Control")).toBeNull();
  });

  it("serves an open document without caching or noindex", async () => {
    const { pending, response } = resolve({ kind: "allowed", document, via: "open" });

    expect(await pending).toEqual({ document, challenged: false });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBeNull();
  });

  it("marks an unlocked protected document as noindex", async () => {
    const { pending, response } = resolve({ kind: "allowed", document, via: "protected" });

    expect(await pending).toEqual({ document, challenged: false });
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("answers a challenge with 401, no-store and noindex", async () => {
    const { pending, response } = resolve({ kind: "challenge", method: "password", document });

    expect(await pending).toEqual({ document, challenged: true });
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("reads the grant presented in the cookie and defaults the path to index", async () => {
    const { pending, execute } = resolve(
      { kind: "allowed", document, via: "protected" },
      `${grantCookieName("doc-1")}=tok-1`,
      "",
    );
    await pending;

    const input = execute.mock.calls[0][0];
    expect(input.nanobookId).toBe("book-1");
    expect(input.path).toBe("index");
    expect(input.viewer.grantFor("doc-1")).toBe("tok-1");
    expect(input.viewer.grantFor("doc-2")).toBeUndefined();
  });
});
