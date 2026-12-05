import { AccessCheckFailedError, type AccessDeniedError } from "../domain/errors";
import type { DenyReason } from "../domain/types";

export const DENIED: Record<DenyReason, { status: number; error: string }> = {
  unauthenticated: { status: 401, error: "Autenticación requerida" },
  forbidden: { status: 403, error: "No tienes permiso sobre este recurso" },
  "not-found": { status: 404, error: "Recurso no encontrado" },
};

/**
 * Respuesta en texto plano de una página cuyo acceso se deniega. Es la misma para cualquier módulo y
 * cualquier recurso, así que «no existe» y «no puedes verlo» (`not-found`) son indistinguibles por
 * construcción: un módulo no necesita conocer el texto de otro para responder igual.
 */
export function accessDeniedPageResponse(reason: DenyReason): Response {
  const { status, error } = DENIED[reason] ?? DENIED.forbidden;
  return new Response(error, { status });
}

/** Respuesta HTTP única para cualquier error de acceso. Nunca expone la causa de un fallo técnico. */
export function accessErrorResponse(error: AccessDeniedError | AccessCheckFailedError): Response {
  if (error instanceof AccessCheckFailedError) {
    return Response.json({ error: "No fue posible comprobar el acceso" }, { status: 500 });
  }

  const decision = error.decision;
  if (decision.effect === "challenge") {
    return Response.json(
      { error: "Este recurso requiere contraseña", challenge: decision.kind },
      { status: 401 },
    );
  }

  const { status, error: message } = DENIED[decision.reason] ?? DENIED.forbidden;
  return Response.json({ error: message }, { status });
}
