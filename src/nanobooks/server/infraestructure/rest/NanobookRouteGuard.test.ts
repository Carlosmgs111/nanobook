import { describe, expect, it, vi } from "vitest";

import { Result } from "../../../../shared/domain/Result";
import { Nanobook } from "../../domain/Nanobook";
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

function guardFor(found: Nanobook | null) {
  return new NanobookRouteGuard(vi.fn().mockResolvedValue(Result.ok(found)) as never).resolve;
}

describe("NanobookRouteGuard", () => {
  it("resolves a read without reading the session or authorizing (documents authorizes)", async () => {
    for (const nanobook of [book(), book("public")]) {
      const getSession = vi.fn().mockResolvedValue({ id: "visitor" });

      expect(await guardFor(nanobook)("manual", "read", getSession)).toEqual({ nanobook, user: null });
      expect(getSession).not.toHaveBeenCalled();
    }
  });

  it("answers 404 without a slug or when the slug does not exist", async () => {
    expect(((await guardFor(book())(undefined, "read", vi.fn())) as Response).status).toBe(404);
    expect(((await guardFor(null)("manual", "read", vi.fn())) as Response).status).toBe(404);
  });

  it("resolves a write with the session user, resolving the session once", async () => {
    const nanobook = book();
    const user = { id: "visitor", name: "Ada", email: "ada@example.com" };
    const getSession = vi.fn().mockResolvedValue(user);

    expect(await guardFor(nanobook)("manual", "write", getSession)).toEqual({ nanobook, user });
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it("answers an anonymous write identically whether the slug exists or not", async () => {
    const lookupMissing = vi.fn().mockResolvedValue(Result.ok(null));
    const lookupExisting = vi.fn().mockResolvedValue(Result.ok(book()));
    const anonymous = () => Promise.resolve(null as User | null);

    const missing = (await new NanobookRouteGuard(lookupMissing as never).resolve("manual", "write", anonymous)) as Response;
    const existing = (await new NanobookRouteGuard(lookupExisting as never).resolve("manual", "write", anonymous)) as Response;

    expect(missing.status).toBe(401);
    expect(existing.status).toBe(401);
    expect(await missing.text()).toBe("Autenticación requerida");
    expect(await existing.text()).toBe("Autenticación requerida");
    expect(lookupMissing).not.toHaveBeenCalled();
    expect(lookupExisting).not.toHaveBeenCalled();
  });
});
