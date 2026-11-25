import { describe, expect, it, vi } from "vitest";
import { AccessDeniedError, type Authorizer } from "../../../authorization/server";
import { Result } from "../../../shared/domain/Result";
import { ReadableNanobooks } from "./ReadableNanobooks";

const denied = new AccessDeniedError({ effect: "deny", reason: "not-found" });

function setup(allowed: boolean) {
  const reading = {
    getNanobookById: vi.fn(async () => Result.ok("nanobook")),
    listNanobooks: vi.fn(async () => Result.ok(["uno"])),
  };
  const authorizer = {
    require: vi.fn(async () => (allowed ? Result.ok(undefined) : Result.fail(denied))),
  } as unknown as Authorizer;
  return { reading, authorizer, readable: new ReadableNanobooks(reading as never, authorizer) };
}

describe("ReadableNanobooks", () => {
  it("get sin permiso de lectura falla y no consulta el repositorio", async () => {
    const { readable, reading } = setup(false);
    const result = await readable.get("actor", "one");
    expect(result.isSuccess).toBe(false);
    expect(result.getError()).toBe(denied);
    expect(reading.getNanobookById).not.toHaveBeenCalled();
  });

  it("get con permiso lee el nanobook tras autorizar read sobre él", async () => {
    const { readable, reading, authorizer } = setup(true);
    const result = await readable.get("actor", "one");
    expect(result.getValue()).toBe("nanobook");
    expect(reading.getNanobookById).toHaveBeenCalledWith("one");
    expect(authorizer.require).toHaveBeenCalledWith(
      expect.objectContaining({ action: "read", resource: { type: "nanobook", id: "one" } }),
    );
  });

  it("list delega en listNanobooks del actor", async () => {
    const { readable, reading } = setup(true);
    expect((await readable.list("actor")).getValue()).toEqual(["uno"]);
    expect(reading.listNanobooks).toHaveBeenCalledWith("actor");
  });
});
