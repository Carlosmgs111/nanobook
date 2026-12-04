import { describe, expect, it } from "vitest";

import {
  AccessCheckFailedError,
  createAuthorizer,
  Subject,
  type Policy,
  type Resource,
} from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import type { AccessGrantCodec, DocumentAccessRepository } from "../../domain/access/ports";
import { DocumentPasswordPolicy } from "./DocumentPasswordPolicy";

const now = new Date("2026-11-04T12:00:00.000Z");

/** Versión de contraseña vigente por documento (null = protección retirada, ausente = sin registro). */
function repository(versions: Record<string, number | null>): DocumentAccessRepository {
  return {
    get: async (documentId) =>
      Result.ok(
        documentId in versions
          ? {
              documentId,
              passwordHash: versions[documentId] === null ? null : "hash",
              passwordVersion: versions[documentId] ?? 0,
            }
          : null,
      ),
    setPasswordHash: async () => {
      throw new Error("no usado");
    },
  };
}

/** Un token válido es exactamente `<documentId>:<versión>`. */
const codec: AccessGrantCodec = {
  issue: () => "",
  verify: (token, { documentId, passwordVersion }) => token === `${documentId}:${passwordVersion}`,
};

const grants = (tokens: Record<string, string>) => (documentId: string) => tokens[documentId];

/** La política de contraseña nunca concede: estas dos hacen de política del módulo dueño del nanobook. */
const readers: Policy = {
  appliesTo: ["document"],
  evaluate: async ({ action }) => (action === "read" ? { effect: "allow" } : { effect: "abstain" }),
};
const writers: Policy = {
  appliesTo: ["document"],
  evaluate: async ({ action, subject }) =>
    action === "write" && (await subject.userId()) === "owner" ? { effect: "allow" } : { effect: "abstain" },
};

function resource(secured: unknown): Resource {
  return { type: "document", id: "doc-1", nanobookId: "nb-1", attributes: { secured } };
}

describe("DocumentPasswordPolicy", () => {
  const authorizerWith = (
    versions: Record<string, number | null> = { "doc-1": 1 },
    extra: Policy[] = [readers, writers],
    accessRepository: DocumentAccessRepository = repository(versions),
  ) => createAuthorizer([new DocumentPasswordPolicy(accessRepository, codec, () => now), ...extra]);

  const read = (
    authorizer: ReturnType<typeof authorizerWith>,
    secured: unknown,
    userId: string | undefined = undefined,
    tokens: Record<string, string> = {},
  ) =>
    authorizer.authorize({
      subject: Subject.of(userId, grants(tokens)),
      action: "read",
      resource: resource(secured),
    });

  it("no se pronuncia en write: sin otra política que conceda, el resultado es forbidden", async () => {
    const authorizer = authorizerWith({ "doc-1": 1 }, []);

    for (const secured of [true, "malformado", undefined]) {
      expect(
        await authorizer.authorize({
          subject: Subject.of("owner"),
          action: "write",
          resource: resource(secured),
        }),
      ).toEqual({ effect: "deny", reason: "forbidden" });
    }
  });

  it("propaga AccessCheckFailedError si el write interno falla por un error técnico", async () => {
    const failing: Policy = {
      appliesTo: ["document"],
      evaluate: async ({ action }) => {
        if (action === "write") throw new Error("boom");
        return { effect: "allow" };
      },
    };

    await expect(read(authorizerWith({ "doc-1": 1 }, [readers, failing]), true)).rejects.toBeInstanceOf(
      AccessCheckFailedError,
    );
  });

  it("se abstiene en la lectura de la colección: la contraseña se aplica documento a documento", async () => {
    const decision = await authorizerWith().authorize({
      subject: Subject.anonymous(),
      action: "read",
      resource: { type: "document", id: "nb-1/*", nanobookId: "nb-1", attributes: { collection: true } },
    });

    // `readers` concede la lectura; la de contraseña no exige desafío ni niega por falta de `secured`.
    expect(decision).toEqual({ effect: "allow" });
  });

  it("deniega con forbidden si la marca secured falta o no es booleana", async () => {
    const authorizer = authorizerWith();

    for (const secured of [undefined, null, "true", 1, ["doc-1"]]) {
      expect(await read(authorizer, secured, "owner")).toEqual({ effect: "deny", reason: "forbidden" });
    }
  });

  it("con un documento no protegido no desafía y concede la política de lectura", async () => {
    expect(await read(authorizerWith(), false)).toEqual({ effect: "allow" });
  });

  it("deja pasar al escritor sin grant", async () => {
    expect(await read(authorizerWith(), true, "owner")).toEqual({ effect: "allow" });
  });

  it("acepta un lector con grant válido", async () => {
    expect(await read(authorizerWith(), true, "reader", { "doc-1": "doc-1:1" })).toEqual({ effect: "allow" });
  });

  it("desafía si no hay grant", async () => {
    expect(await read(authorizerWith(), true, "reader")).toEqual({ effect: "challenge", kind: "password" });
  });

  it("desafía con un grant de otra versión de la contraseña, expirado o manipulado", async () => {
    const challenge = { effect: "challenge", kind: "password" };

    expect(await read(authorizerWith({ "doc-1": 2 }), true, "reader", { "doc-1": "doc-1:1" })).toEqual(challenge);
    expect(await read(authorizerWith(), true, "reader", { "doc-1": "manipulado" })).toEqual(challenge);

    const expired = createAuthorizer([
      new DocumentPasswordPolicy(repository({ "doc-1": 1 }), { issue: () => "", verify: () => false }, () => now),
      readers,
      writers,
    ]);
    expect(await read(expired, true, "reader", { "doc-1": "doc-1:1" })).toEqual(challenge);
  });

  it("desafía si el hash falta o el registro no existe", async () => {
    const cases: Array<Record<string, number | null>> = [{ "doc-1": null }, {}];
    for (const versions of cases) {
      expect(await read(authorizerWith(versions), true, "reader", { "doc-1": "doc-1:0" })).toEqual({
        effect: "challenge",
        kind: "password",
      });
    }
  });

  it("desafía, nunca concede, si falla el repositorio de acceso", async () => {
    const failing: DocumentAccessRepository = {
      get: async () => Result.fail(new Error("db caída")),
      setPasswordHash: async () => {
        throw new Error("no usado");
      },
    };

    expect(
      await read(authorizerWith({}, [readers, writers], failing), true, "reader", { "doc-1": "doc-1:1" }),
    ).toEqual({ effect: "challenge", kind: "password" });
  });
});
