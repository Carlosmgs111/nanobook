import { describe, expect, it, vi } from "vitest";
import { DocumentAlreadyExistsError } from "../../../../documents/server/domain/errors";
import { Result } from "../../../../shared/domain/Result";
import { Nanobook } from "../../domain/Nanobook";
import { DocumentModuleRootDocument } from "./DocumentModuleRootDocument";

vi.mock("../../../../shared/infrastructure/database/drizzleDatabase", () => ({ db: {} }));
vi.mock("astro:env/server", () => ({ BETTER_AUTH_SECRET: undefined }));

function createNanobook(): Nanobook {
  return Nanobook.create({
    id: "nb-1",
    ownerId: "owner-1",
    slug: "architecture",
    name: "Architecture",
    visibility: "private",
    settings: { theme: { kind: "official", id: "monocromo" } },
    setupStatus: "pending",
  }).getValue();
}

function setup() {
  const execute = vi.fn(async (): Promise<Result<Error, unknown>> => Result.ok({}));
  const documentModule = { createDocument: { execute } } as any;
  return { execute, adapter: new DocumentModuleRootDocument(documentModule) };
}

describe("DocumentModuleRootDocument", () => {
  it("creates the root document as the owner, with no separate lookup", async () => {
    const { adapter, execute } = setup();

    const result = await adapter.ensure(createNanobook());

    expect(result.isSuccess).toBe(true);
    expect(execute).toHaveBeenCalledExactlyOnceWith(
      "nb-1",
      {
        id: "root-nb-1",
        path: "index",
        title: "Architecture",
        description: "Architecture",
        content: "```index-list\n```\n",
        author: "owner-1",
      },
      "owner-1",
    );
  });

  it("succeeds when the root document already exists, so the creation can be retried", async () => {
    const { adapter, execute } = setup();
    execute.mockResolvedValueOnce(Result.fail(new DocumentAlreadyExistsError("index")));

    expect((await adapter.ensure(createNanobook())).isSuccess).toBe(true);
  });

  it("propagates any other createDocument failure", async () => {
    const { adapter, execute } = setup();
    const failure = new Error("root unavailable");
    execute.mockResolvedValueOnce(Result.fail(failure));

    const result = await adapter.ensure(createNanobook());

    expect(result.isSuccess).toBe(false);
    expect(result.getError()).toBe(failure);
  });

  it("turns an exception into a failure", async () => {
    const { adapter, execute } = setup();
    execute.mockRejectedValueOnce(new Error("boom"));

    const result = await adapter.ensure(createNanobook());

    expect(result.isSuccess).toBe(false);
    expect(result.getError().message).toBe("boom");
  });
});
