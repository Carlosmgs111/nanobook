import { describe, expect, it, vi } from "vitest";

import { Result } from "../../../../shared/domain/Result";
import { createAuthorizer } from "../../../../authorization/server";
import { NanobookAccessPolicy } from "../access/NanobookAccessPolicy";
import { Nanobook } from "../../domain/Nanobook";
import { InMemoryNanobookRepository } from "../repository/InMemoryNanobookRepository";
import { NanobookRouteGuard } from "./NanobookRouteGuard";

type User = { id: string; name?: string; email?: string };

function book(visibility?: "public") {
  return Nanobook.create({
    id: "book-1",
    ownerId: "owner-1",
    slug: "manual",
    name: "Manual",
    ...(visibility ? { visibility } : {}),
  }).getValue();
}

function guardFor(nanobook: Nanobook, found: Nanobook | null = nanobook) {
  const authorizer = createAuthorizer([new NanobookAccessPolicy(new InMemoryNanobookRepository([nanobook]))]);
  return new NanobookRouteGuard(vi.fn().mockResolvedValue(Result.ok(found)) as never, authorizer).resolve;
}

const route = (nanobook: Nanobook, session: User | null, permission: "read" | "write") =>
  guardFor(nanobook)("manual", permission, vi.fn().mockResolvedValue(session));

describe("NanobookRouteGuard", () => {
  it("returns the resolved nanobook and session actor after authorizing a read", async () => {
    const nanobook = book();
    const user = { id: "owner-1", name: "Ada", email: "ada@example.com" };

    expect(await route(nanobook, user, "read")).toEqual({ nanobook, user });
  });

  it("reads a session only after resolving that a private nanobook needs it", async () => {
    const nanobook = book();
    const started: string[] = [];
    let resolveNanobook: ((result: Result<never, Nanobook>) => void) | undefined;
    let resolveSession: ((session: User) => void) | undefined;
    const guard = new NanobookRouteGuard(
      (() =>
        new Promise<Result<never, Nanobook>>((resolve) => {
          started.push("nanobook");
          resolveNanobook = resolve;
        })) as never,
      createAuthorizer([new NanobookAccessPolicy(new InMemoryNanobookRepository([nanobook]))]),
    ).resolve;

    const pending = guard("manual", "read", () =>
      new Promise<User>((resolve) => {
        started.push("session");
        resolveSession = resolve;
      }),
    );

    await Promise.resolve();
    expect(started).toEqual(["nanobook"]);

    resolveNanobook?.(Result.ok(nanobook));
    await new Promise((resolve) => setTimeout(resolve));
    expect(started).toEqual(["nanobook", "session"]);

    const user = { id: "owner-1", name: "Ada", email: "ada@example.com" };
    resolveSession?.(user);
    await expect(pending).resolves.toEqual({ nanobook, user });
  });

  it("allows an anonymous read of a public nanobook", async () => {
    const nanobook = book("public");

    expect(await route(nanobook, null, "read")).toEqual({ nanobook, user: null });
  });

  it("does not read a session before serving a public nanobook", async () => {
    const nanobook = book("public");
    const getSession = vi.fn().mockResolvedValue({ id: "owner-1" });

    expect(await guardFor(nanobook)("manual", "read", getSession)).toEqual({ nanobook, user: null });
    expect(getSession).not.toHaveBeenCalled();
  });

  it("answers 404 without a slug", async () => {
    const result = await guardFor(book())(undefined, "read", vi.fn());

    expect((result as Response).status).toBe(404);
  });

  it("hides a private nanobook from a non-owner", async () => {
    const result = await route(book(), { id: "visitor" }, "read");

    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(404);
  });

  it("requires a session before allowing a write", async () => {
    const result = await route(book("public"), null, "write");

    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(401);
  });

  it("allows the owner to write", async () => {
    const nanobook = book();
    const user = { id: "owner-1", name: "Ada", email: "ada@example.com" };

    expect(await route(nanobook, user, "write")).toEqual({ nanobook, user });
  });

  it("answers 403 to a non-owner writing on a public nanobook", async () => {
    const result = await route(book("public"), { id: "visitor" }, "write");

    expect((result as Response).status).toBe(403);
  });

  it("answers 404 to a non-owner writing on a private nanobook", async () => {
    const result = await route(book(), { id: "visitor" }, "write");

    expect((result as Response).status).toBe(404);
  });

  it("answers an anonymous write identically whether the slug exists or not, resolving the session once", async () => {
    const nanobook = book();
    const missingSession = vi.fn().mockResolvedValue(null);
    const existingSession = vi.fn().mockResolvedValue(null);

    const missing = (await guardFor(nanobook, null)("manual", "write", missingSession)) as Response;
    const existing = (await guardFor(nanobook)("manual", "write", existingSession)) as Response;

    expect(missing.status).toBe(401);
    expect(existing.status).toBe(401);
    expect(await missing.text()).toBe("Autenticación requerida");
    expect(await existing.text()).toBe("Autenticación requerida");
    expect(missingSession).toHaveBeenCalledTimes(1);
    expect(existingSession).toHaveBeenCalledTimes(1);
  });

  it("resolves the session once when an authenticated user writes", async () => {
    const nanobook = book();
    const user = { id: "owner-1", name: "Ada", email: "ada@example.com" };
    const getSession = vi.fn().mockResolvedValue(user);

    expect(await guardFor(nanobook)("manual", "write", getSession)).toEqual({ nanobook, user });
    expect(getSession).toHaveBeenCalledTimes(1);
  });
});
