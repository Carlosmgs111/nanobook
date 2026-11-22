import { describe, expect, it } from "vitest";
import { AccessCheckFailedError, AccessDeniedError } from "../../../../authorization/server";
import { AgentScopeDeniedError } from "../../application/errors";
import { baseErrorMapper } from "./baseErrorMapper";

describe("baseErrorMapper", () => {
  it.each([
    [new AccessDeniedError({ effect: "deny", reason: "forbidden" }), 403, "No tienes permiso sobre este recurso"],
    [new AccessDeniedError({ effect: "deny", reason: "not-found" }), 404, "Recurso no encontrado"],
    [new AccessDeniedError({ effect: "deny", reason: "unauthenticated" }), 401, "Autenticación requerida"],
    [new AccessDeniedError({ effect: "challenge", kind: "password" }), 401, "Este recurso requiere contraseña"],
    [new AccessCheckFailedError(new Error("db caída")), 500, "La operación no pudo completarse"],
    [new AgentScopeDeniedError("nanobooks:write"), 403, "El token no incluye el scope nanobooks:write"],
  ])("maps access and scope errors to fixed messages", (error, code, message) => {
    expect(baseErrorMapper(error)).toEqual({ code, error: message });
  });

  it("does not recognise other errors", () => {
    expect(baseErrorMapper(new Error("otro"))).toBeUndefined();
  });
});
