import { describe, expect, it, vi } from "vitest";
import type { ReadDocumentResult } from "../../application/ReadDocument";
import type { ReadDocumentForWriteResult } from "../../application/ReadDocumentForWrite";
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
  const pending = new DocumentRouteGuard({ execute }, { execute: vi.fn() }).resolve({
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

  it("answers a denied nanobook read with 404 so the nanobook's existence is not revealed", async () => {
    for (const reason of ["unauthenticated", "forbidden", "not-found"] as const) {
      const { pending, response } = resolve({ kind: "denied", reason });
      const result = (await pending) as Response;

      expect(result.status).toBe(404);
      expect(await result.text()).toBe("Recurso no encontrado");
      expect(response.headers.get("Cache-Control")).toBeNull();
    }
  });
});

describe("DocumentRouteGuard.resolveWrite", () => {
  function resolveWrite(result: ReadDocumentForWriteResult, path: string | undefined = "guia") {
    const execute = vi.fn().mockResolvedValue(result);
    const pending = new DocumentRouteGuard({ execute: vi.fn() }, { execute }).resolveWrite({
      nanobookId: "book-1",
      path,
      userId: "owner",
    });
    return { pending, execute };
  }

  it("reads the edited document for writing as the session user, index when there is no path", async () => {
    const { pending, execute } = resolveWrite({ kind: "writable", document });

    expect(await pending).toEqual({ document });
    expect(execute).toHaveBeenCalledExactlyOnceWith({ nanobookId: "book-1", path: "guia", actorId: "owner" });

    const root = resolveWrite({ kind: "writable", document }, "");
    await root.pending;
    expect(root.execute).toHaveBeenCalledWith(expect.objectContaining({ path: "index" }));
  });

  it("answers 404 when the writer opens a missing document", async () => {
    const result = (await resolveWrite({ kind: "not-found" }).pending) as Response;

    expect(result.status).toBe(404);
    expect(await result.text()).toBe("Document not found");
  });

  it("maps a denied write to 403 or 404 in plain text", async () => {
    const forbidden = (await resolveWrite({ kind: "denied", reason: "forbidden" }).pending) as Response;
    const hidden = (await resolveWrite({ kind: "denied", reason: "not-found" }).pending) as Response;

    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).toBe("No tienes permiso sobre este recurso");
    expect(hidden.status).toBe(404);
    expect(await hidden.text()).toBe("Recurso no encontrado");
  });
});
