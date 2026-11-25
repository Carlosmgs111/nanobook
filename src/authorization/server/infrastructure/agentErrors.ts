import { AgentToolError } from "../../../shared/server/agents/AgentToolError";
import { AccessCheckFailedError, AccessDeniedError } from "../domain/errors";
import { DENIED } from "./http";

/**
 * Traduce un error de acceso al que ve un agente, con los mismos mensajes fijos que la respuesta
 * HTTP: no distingue un recurso inexistente de uno sin permiso y no expone la causa de un fallo
 * técnico. Devuelve `undefined` si el error no es de acceso.
 */
export function accessToolError(error: unknown): AgentToolError | undefined {
  if (error instanceof AccessCheckFailedError) {
    return new AgentToolError(500, "No fue posible comprobar el acceso");
  }
  if (!(error instanceof AccessDeniedError)) return undefined;

  const decision = error.decision;
  if (decision.effect === "challenge") {
    return new AgentToolError(401, "Este recurso requiere contraseña");
  }
  const { status, error: message } = DENIED[decision.reason] ?? DENIED.forbidden;
  return new AgentToolError(status, message);
}
