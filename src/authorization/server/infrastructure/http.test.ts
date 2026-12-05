import { describe, expect, it } from "vitest";

import { AccessCheckFailedError, AccessDeniedError } from "../domain/errors";
import { accessDeniedPageResponse, accessErrorResponse } from "./http";

describe("accessErrorResponse", () => {
  it.each([
    ["unauthenticated", 401],
    ["forbidden", 403],
    ["not-found", 404],
  ] as const)("traduce deny(%s) a %i", async (reason, status) => {
    const response = accessErrorResponse(new AccessDeniedError({ effect: "deny", reason }));

    expect(response.status).toBe(status);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(typeof (await response.json()).error).toBe("string");
  });

  it("traduce un motivo de deny inválido a 403", () => {
    const response = accessErrorResponse(new AccessDeniedError({ effect: "deny", reason: "nope" } as never));

    expect(response.status).toBe(403);
  });

  it("traduce challenge a 401 indicando el tipo de reto", async () => {
    const response = accessErrorResponse(new AccessDeniedError({ effect: "challenge", kind: "password" }));

    expect(response.status).toBe(401);
    expect((await response.json()).challenge).toBe("password");
  });

  it("traduce un fallo técnico a 500 sin exponer la causa", async () => {
    const response = accessErrorResponse(new AccessCheckFailedError(new Error("secreto de la db")));
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body).not.toContain("secreto de la db");
  });
});

describe("accessDeniedPageResponse", () => {
  it.each([
    ["unauthenticated", 401, "Autenticación requerida"],
    ["forbidden", 403, "No tienes permiso sobre este recurso"],
    ["not-found", 404, "Recurso no encontrado"],
  ] as const)("traduce %s a %i en texto plano neutro", async (reason, status, text) => {
    const response = accessDeniedPageResponse(reason);

    expect(response.status).toBe(status);
    expect(await response.text()).toBe(text);
  });

  it("traduce un motivo inválido a 403", () => {
    expect(accessDeniedPageResponse("nope" as never).status).toBe(403);
  });
});
