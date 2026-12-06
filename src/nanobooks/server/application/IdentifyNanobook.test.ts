import { describe, expect, it, vi } from "vitest";
import { AccessCheckFailedError, Subject, type Authorizer } from "../../../authorization/server";
import { Result } from "../../../shared/domain/Result";
import { Nanobook } from "../domain/Nanobook";
import { IdentifyNanobook } from "./IdentifyNanobook";

function nanobook() {
  return Nanobook.create({
    id: "nb-1",
    ownerId: "owner-1",
    slug: "finanzas",
    name: "Finanzas",
    visibility: "private",
    settings: { theme: { kind: "official", id: "monocromo" } },
    setupStatus: "ready",
  }).getValue();
}

function setup(effect: "allow" | "deny" = "allow", found: Nanobook | null = nanobook()) {
  const getNanobookBySlug = vi.fn(async () => Result.ok<Error, Nanobook | null>(found));
  const authorize = vi.fn(async () =>
    effect === "allow" ? { effect: "allow" as const } : { effect: "deny" as const, reason: "not-found" as const },
  );
  const authorizer = { authorize, require: vi.fn() } as unknown as Authorizer;
  return { getNanobookBySlug, authorize, identify: new IdentifyNanobook({ getNanobookBySlug } as never, authorizer) };
}

const viewer = Subject.of("reader");
const request = () => new Request("https://nanobook.test/n/finanzas");

describe("IdentifyNanobook", () => {
  it("returns the identity after authorizing read on the nanobook", async () => {
    const { identify, authorize } = setup();

    expect(await identify.execute(request(), "finanzas", viewer)).toEqual({ id: "nb-1", slug: "finanzas", name: "Finanzas" });
    expect(authorize).toHaveBeenCalledExactlyOnceWith({
      subject: viewer,
      action: "read",
      resource: { type: "nanobook", id: "nb-1" },
    });
  });

  it("returns null both for a nanobook the viewer cannot read and for a missing one", async () => {
    expect(await setup("deny").identify.execute(request(), "finanzas", viewer)).toBeNull();
    const missing = setup("allow", null);
    expect(await missing.identify.execute(request(), "otro", viewer)).toBeNull();
    expect(missing.authorize).not.toHaveBeenCalled();
  });

  it("looks up and authorizes once per request and slug", async () => {
    const { identify, getNanobookBySlug, authorize } = setup();
    const page = request();

    await Promise.all([identify.execute(page, "finanzas", viewer), identify.execute(page, "finanzas", viewer)]);
    await identify.execute(request(), "finanzas", viewer);

    expect(getNanobookBySlug).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(2);
  });

  it("propagates a failure to decide instead of hiding it as a missing nanobook", async () => {
    const { identify, authorize } = setup();
    const failure = new AccessCheckFailedError(new Error("db down"));
    authorize.mockRejectedValueOnce(failure);

    await expect(identify.execute(request(), "finanzas", viewer)).rejects.toBe(failure);
  });
});
