import { AccessCheckFailedError, AccessDeniedError } from "../../../../authorization/server";
import type { AgentErrorMapper } from "../../../../shared/server/agents/AgentToolRegistry";
import { AgentScopeDeniedError } from "../../application/errors";

/** Errores propios de `agents`: acceso (mensajes fijos, un `not-found` no se distingue de un recurso inexistente) y scope. */
export const baseErrorMapper: AgentErrorMapper = (error) => {
  if (error instanceof AccessDeniedError) {
    const decision = error.decision;
    if (decision.effect === "challenge") return { code: 401, error: "Este recurso requiere contraseña" };
    switch (decision.reason) {
      case "unauthenticated":
        return { code: 401, error: "Autenticación requerida" };
      case "not-found":
        return { code: 404, error: "Recurso no encontrado" };
      default:
        return { code: 403, error: "No tienes permiso sobre este recurso" };
    }
  }
  if (error instanceof AccessCheckFailedError) {
    return { code: 500, error: "La operación no pudo completarse" };
  }
  if (error instanceof AgentScopeDeniedError) {
    return { code: 403, error: error.message };
  }
  return undefined;
};
