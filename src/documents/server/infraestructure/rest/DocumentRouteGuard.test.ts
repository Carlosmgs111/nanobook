import { describe, expect, it, vi } from "vitest";
import { createAuthorizer, type Policy } from "../../../../authorization/server";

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
  const pending = new DocumentRouteGuard({ execute }, createAuthorizer()).resolve({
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
      expect(await result.text()).toBe("Nanobook not found");
      expect(response.headers.get("Cache-Control")).toBeNull();
    }
  });
});

describe("DocumentRouteGuard.resolveWrite", () => {
  const ownerPolicy: Policy = {
    appliesTo: ["document"],
    evaluate: async ({ subject }) => {
      const userId = await subject.userId();
      if (userId === "owner") return { effect: "allow" };
      return { effect: "deny", reason: userId === "stranger" ? "not-found" : "forbidden" };
    },
  };
  const resolveWrite = (userId: string, authorizer = createAuthorizer([ownerPolicy])) =>
    new DocumentRouteGuard({ execute: vi.fn() }, authorizer).resolveWrite({ nanobookId: "book-1", path: "guia", userId });

  it("asks to write the edited document, in documents' own vocabulary", async () => {
    const authorizer = createAuthorizer([ownerPolicy]);
    const authorize = vi.spyOn(authorizer, "authorize");

    await resolveWrite("owner", authorizer);

    expect(authorize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ action: "write", resource: { type: "document", id: "guia", nanobookId: "book-1" } }),
    );
  });

  it("lets the writer through", async () => {
    expect(await resolveWrite("owner")).toBeNull();
  });

  it("maps a denied write to 403 or 404 in plain text", async () => {
    const forbidden = (await resolveWrite("visitor"))!;
    const hidden = (await resolveWrite("stranger"))!;

    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).toBe("No tienes permiso de edición sobre el nanobook");
    expect(hidden.status).toBe(404);
    expect(await hidden.text()).toBe("Nanobook not found");
  });
});
