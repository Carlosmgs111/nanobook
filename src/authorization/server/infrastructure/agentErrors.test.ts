import { describe, expect, it } from "vitest";
import { AgentToolError } from "../../../shared/server/agents/AgentToolError";
import { AccessCheckFailedError, AccessDeniedError } from "../domain/errors";
import { accessToolError } from "./agentErrors";

describe("accessToolError", () => {
  it.each([
    ["unauthenticated", 401, "Autenticación requerida"],
    ["forbidden", 403, "No tienes permiso sobre este recurso"],
    ["not-found", 404, "Recurso no encontrado"],
  ] as const)("translates deny(%s) to %i with a fixed message", (reason, code, message) => {
    const error = accessToolError(new AccessDeniedError({ effect: "deny", reason }));

    expect(error).toBeInstanceOf(AgentToolError);
    expect(error).toMatchObject({ code, message });
  });

  it("translates an unknown deny reason to 403", () => {
    expect(accessToolError(new AccessDeniedError({ effect: "deny", reason: "nope" } as never))?.code).toBe(403);
  });

  it("translates a challenge to 401 asking for the password", () => {
    expect(accessToolError(new AccessDeniedError({ effect: "challenge", kind: "password" }))).toMatchObject({
      code: 401,
      message: "Este recurso requiere contraseña",
    });
  });

  it("hides the cause of a failed check", () => {
    const error = accessToolError(new AccessCheckFailedError(new Error("secret")));

    expect(error).toMatchObject({ code: 500, message: "No fue posible comprobar el acceso" });
  });

  it("does not recognize other errors", () => {
    expect(accessToolError(new Error("x"))).toBeUndefined();
  });
});
